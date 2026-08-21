// -----------------------------------------------------------------------------
// SSRF-hardened outbound fetch for manager-supplied URLs.
//
// content-sources link ingestion (lib/contentIngestion.ts) lets a manager
// hand the server an arbitrary URL to fetch. Without safeguards a manager
// could point that at localhost, the Replit sidecar, cloud metadata
// endpoints (169.254.169.254), or any other internal-only service, and have
// the response persisted as searchable content_chunks — a classic SSRF
// exfiltration path. This module is the only sanctioned way to fetch a
// manager-supplied URL:
//   - only http/https are allowed
//   - every resolved IP for the hostname must be public (no loopback,
//     private, link-local, unique-local, or other reserved ranges)
//   - the request is pinned to the IP address that was actually validated
//     (via a custom dns lookup passed to undici), so DNS cannot be
//     switched out between validation and connection (DNS rebinding)
//   - redirects are not followed automatically; each hop is re-validated
//     the same way, up to a small limit
// -----------------------------------------------------------------------------
import { lookup as dnsLookup } from "node:dns";
import { Agent, fetch as undiciFetch } from "undici";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 15 * 1024 * 1024; // 15MB
const FETCH_TIMEOUT_MS = 15_000;

export class UnsafeUrlError extends Error {}

// IPv6 transition/translation prefixes that embed or map to an IPv4
// address. ipaddr.js's range() classifies these as plain "unicast" (they
// ARE globally routable IPv6 space), but the embedded/mapped IPv4 address
// can itself be private/loopback/reserved — e.g. 2002:7f00:1:: (6to4)
// decodes to 127.0.0.1. Rather than trying to decode every transition
// scheme, refuse the carrier prefixes outright: nothing this app ingests
// legitimately arrives over 6to4/Teredo/NAT64.
const IPV6_TRANSITION_PREFIXES: Array<[string, number]> = [
  ["2002::", 16], // 6to4
  ["2001::", 32], // Teredo
  ["64:ff9b::", 96], // NAT64 / RFC6052
  ["64:ff9b:1::", 48], // NAT64 local-use (RFC8215)
];

/**
 * True if the address is anything other than plain public unicast space.
 *
 * Uses ipaddr.js's built-in range classification instead of a hand-rolled
 * CIDR list — a hand-rolled allowlist previously missed carrier-grade NAT
 * (100.64.0.0/10), benchmarking (198.18.0.0/15), and other IANA
 * special-purpose ranges, all of which can front internal services. Every
 * range other than "unicast" (v4) / "unicast" (v6) is treated as unsafe:
 * this includes private, loopback, link-local, carrierGradeNat, multicast,
 * broadcast, reserved, unspecified, uniqueLocal, and ipv4-mapped addresses.
 * IPv6 transition prefixes are rejected explicitly on top of that, since
 * ipaddr.js classifies them as "unicast" even though they carry an
 * embedded IPv4 address that bypasses the IPv4 checks above.
 */
function isDisallowedIp(address: string): boolean {
  let parsed;
  try {
    parsed = ipaddr.process(address); // normalizes IPv4-mapped IPv6 to IPv4
  } catch {
    return true; // fail closed on anything unparseable
  }

  if (parsed.kind() === "ipv6") {
    for (const [prefix, bits] of IPV6_TRANSITION_PREFIXES) {
      if (parsed.match(ipaddr.parse(prefix), bits)) {
        return true;
      }
    }
  }

  const range = parsed.range();
  return range !== "unicast";
}

/**
 * Resolve `hostname` and throw UnsafeUrlError unless every resolved address
 * is public. Returns the first validated address plus its family, which the
 * caller pins the actual connection to.
 */
async function resolvePublicAddress(
  hostname: string,
): Promise<{ address: string; family: number }> {
  // `new URL(...).hostname` keeps the brackets around IPv6 literals
  // (e.g. "[::1]"), but dns.lookup expects the bare address.
  const lookupHost =
    hostname.startsWith("[") && hostname.endsWith("]")
      ? hostname.slice(1, -1)
      : hostname;

  const addresses = await new Promise<{ address: string; family: number }[]>(
    (resolve, reject) => {
      dnsLookup(lookupHost, { all: true, verbatim: true }, (err, results) => {
        if (err) reject(err);
        else resolve(results);
      });
    },
  );

  if (addresses.length === 0) {
    throw new UnsafeUrlError(`Could not resolve host: ${hostname}`);
  }
  for (const { address } of addresses) {
    if (isDisallowedIp(address)) {
      throw new UnsafeUrlError(
        `Refusing to fetch ${hostname}: resolves to a private or reserved address`,
      );
    }
  }
  return addresses[0];
}

/**
 * Fetch a manager-supplied URL with SSRF protections. Throws UnsafeUrlError
 * for any URL/redirect target that is not a plain public http(s) host.
 * Returns the raw response bytes (not text) so callers can sniff/parse
 * binary formats like PDF instead of assuming UTF-8 text.
 */
export async function safeFetchBytes(
  inputUrl: string,
  init?: { headers?: Record<string, string> },
): Promise<{ buffer: Buffer; contentType: string }> {
  let currentUrl = inputUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new UnsafeUrlError(`Unsupported protocol: ${parsed.protocol}`);
    }

    const pinned = await resolvePublicAddress(parsed.hostname);

    // Pin the TCP connection to the address we just validated, so a
    // DNS record that changes between validation and connect (DNS
    // rebinding) cannot redirect the request to an internal host. The
    // Host header / TLS SNI still use the original hostname.
    //
    // Node's happy-eyeballs connect logic (autoSelectFamily, default since
    // Node 18) calls this lookup with `{ all: true }` and expects the
    // array-of-addresses callback form, not the single (err, address,
    // family) form — handle both or the socket never connects.
    const pinnedLookup: LookupFunction = (
      _hostname: string,
      options: unknown,
      callback: unknown,
    ) => {
      const cb = (typeof options === "function" ? options : callback) as (
        ...args: unknown[]
      ) => void;
      const wantsAll =
        typeof options === "object" && options !== null && (options as { all?: boolean }).all;
      if (wantsAll) {
        cb(null, [{ address: pinned.address, family: pinned.family }]);
      } else {
        cb(null, pinned.address, pinned.family);
      }
    };

    const agent = new Agent({ connect: { lookup: pinnedLookup } });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await undiciFetch(currentUrl, {
        dispatcher: agent,
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "SkillsRocket-ContentIngestion/1.0",
          ...init?.headers,
        },
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        if (!location) {
          throw new UnsafeUrlError("Redirect response missing Location header");
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`Failed to fetch link: HTTP ${response.status}`);
      }

      const contentLength = Number(response.headers.get("content-length") ?? 0);
      if (contentLength > MAX_RESPONSE_BYTES) {
        throw new UnsafeUrlError("Response exceeds maximum allowed size");
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_RESPONSE_BYTES) {
        throw new UnsafeUrlError("Response exceeds maximum allowed size");
      }

      return {
        buffer: Buffer.from(arrayBuffer),
        contentType: response.headers.get("content-type") ?? "",
      };
    } finally {
      clearTimeout(timeout);
      await agent.close();
    }
  }

  throw new UnsafeUrlError("Too many redirects");
}
