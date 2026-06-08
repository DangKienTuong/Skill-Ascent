import type { CodingTestCase } from "./schema/codingChallenges";
import type { LabTask } from "./schema/labSimulations";

export interface SeedCodingChallenge {
  slug: string;
  certSlug: string | null;
  title: string;
  description: string;
  language: "python" | "javascript";
  difficulty: "Easy" | "Medium" | "Hard";
  topic: string;
  starterCode: string;
  examples: string[];
  constraints: string[];
  testCases: CodingTestCase[];
  hints: string[];
  timeLimitSeconds: number;
  orderIndex: number;
}

export interface SeedLab {
  slug: string;
  certSlug: string | null;
  title: string;
  description: string;
  provider: "AWS" | "Azure" | "Google Cloud";
  difficulty: "Easy" | "Medium" | "Hard";
  goal: string;
  requiredComponents: string[];
  tasks: LabTask[];
  guideUrl: string | null;
  orderIndex: number;
}

export const CODING_CHALLENGES: SeedCodingChallenge[] = [
  {
    slug: "lambda-event-counter",
    certSlug: "aws-clf-c02",
    title: "Lambda: Count S3 Event Records",
    description:
      "An AWS Lambda is triggered by an S3 event. The event payload arrives on standard input as the number of records to process. Read that integer and print how many records the function will handle. This mirrors iterating over `event['Records']` in a real handler.",
    language: "python",
    difficulty: "Easy",
    topic: "Serverless",
    starterCode:
      "# Read the number of S3 records from input and print the count\nn = int(input())\n# Your code here\n",
    examples: ["Input: 3  ->  Output: 3", "Input: 0  ->  Output: 0"],
    constraints: ["0 <= records <= 1000"],
    testCases: [
      { name: "Three records", input: "3\n", expectedOutput: "3" },
      { name: "No records", input: "0\n", expectedOutput: "0" },
      { name: "Many records", input: "250\n", expectedOutput: "250", hidden: true },
    ],
    hints: [
      "Use input() to read the line, then int() to convert it.",
      "Just print the integer you read back out.",
    ],
    timeLimitSeconds: 0,
    orderIndex: 0,
  },
  {
    slug: "s3-cost-estimator",
    certSlug: "aws-clf-c02",
    title: "S3 Storage Cost Estimator",
    description:
      "Estimate a monthly S3 bill. Input is two numbers on separate lines: gigabytes stored and the price per GB in cents. Print the total monthly cost in dollars, rounded to two decimal places.",
    language: "python",
    difficulty: "Easy",
    topic: "Billing & Pricing",
    starterCode:
      "gb = float(input())\ncents = float(input())\n# Print total cost in dollars, 2 decimals\n",
    examples: ["Input: 100 / 2.3  ->  Output: 2.30"],
    constraints: ["0 <= gb <= 1e6", "price is in cents per GB"],
    testCases: [
      { name: "Basic", input: "100\n2.3\n", expectedOutput: "2.30" },
      { name: "Larger", input: "500\n2.0\n", expectedOutput: "10.00" },
      { name: "Zero storage", input: "0\n2.3\n", expectedOutput: "0.00", hidden: true },
    ],
    hints: [
      "Total cents = gb * cents. Divide by 100 for dollars.",
      "Use an f-string like f\"{value:.2f}\" to format two decimals.",
    ],
    timeLimitSeconds: 0,
    orderIndex: 1,
  },
  {
    slug: "iam-policy-validator",
    certSlug: "aws-saa-c03",
    title: "IAM Least-Privilege Checker",
    description:
      "Read a list of IAM actions (one per line, terminated by a line containing END). Print the number of actions that grant wildcard access (any action containing a '*'). Least-privilege reviews flag these.",
    language: "python",
    difficulty: "Medium",
    topic: "Secure Architecture",
    starterCode:
      "count = 0\nwhile True:\n    line = input()\n    if line == 'END':\n        break\n    # Your code here\nprint(count)\n",
    examples: ["s3:GetObject, s3:*, END  ->  1"],
    constraints: ["At most 100 actions"],
    testCases: [
      {
        name: "One wildcard",
        input: "s3:GetObject\ns3:*\nEND\n",
        expectedOutput: "1",
      },
      {
        name: "No wildcards",
        input: "ec2:DescribeInstances\niam:GetUser\nEND\n",
        expectedOutput: "0",
      },
      {
        name: "All wildcards",
        input: "*\ns3:*\nec2:*\nEND\n",
        expectedOutput: "3",
        hidden: true,
      },
    ],
    hints: [
      "Check `if '*' in line` for each action before END.",
      "Increment count and print it once after the loop.",
    ],
    timeLimitSeconds: 600,
    orderIndex: 2,
  },
  {
    slug: "autoscaling-target",
    certSlug: "aws-saa-c03",
    title: "Auto Scaling Desired Capacity",
    description:
      "Given current average CPU utilization and a target, compute the desired instance count. Input: current instances, current CPU %, target CPU %. Use desired = ceil(current * currentCpu / targetCpu). Print the desired count.",
    language: "javascript",
    difficulty: "Medium",
    topic: "High-Performing Architecture",
    starterCode:
      "// readLine() returns the next input line\nconst instances = parseInt(readLine());\nconst currentCpu = parseFloat(readLine());\nconst targetCpu = parseFloat(readLine());\n// Print the desired instance count\n",
    examples: ["4 instances at 80% CPU, target 40%  ->  8"],
    constraints: ["1 <= instances <= 1000", "0 < targetCpu <= 100"],
    testCases: [
      { name: "Scale up", input: "4\n80\n40\n", expectedOutput: "8" },
      { name: "Steady", input: "4\n40\n40\n", expectedOutput: "4" },
      { name: "Round up", input: "3\n50\n40\n", expectedOutput: "4", hidden: true },
    ],
    hints: [
      "Use Math.ceil for the rounding.",
      "console.log the computed integer.",
    ],
    timeLimitSeconds: 600,
    orderIndex: 3,
  },
  {
    slug: "cloud-function-greet",
    certSlug: "gcp-ace",
    title: "Cloud Function: Greeting Handler",
    description:
      "A Google Cloud Function receives a name on standard input and must return a greeting. Read the name and print 'Hello, <name>!'. Trim surrounding whitespace from the name.",
    language: "python",
    difficulty: "Easy",
    topic: "Deploying & Implementing",
    starterCode: "name = input().strip()\n# Print the greeting\n",
    examples: ["Input: Ada  ->  Output: Hello, Ada!"],
    constraints: ["Name is a single line of text"],
    testCases: [
      { name: "Simple", input: "Ada\n", expectedOutput: "Hello, Ada!" },
      { name: "Whitespace", input: "  Grace  \n", expectedOutput: "Hello, Grace!" },
      { name: "Hidden", input: "Linus\n", expectedOutput: "Hello, Linus!", hidden: true },
    ],
    hints: [
      "Use an f-string: f\"Hello, {name}!\".",
      "Remember to .strip() the input.",
    ],
    timeLimitSeconds: 0,
    orderIndex: 4,
  },
  {
    slug: "gcs-bucket-namer",
    certSlug: "gcp-ace",
    title: "Validate GCS Bucket Name",
    description:
      "Cloud Storage bucket names must be lowercase, 3-63 characters, and contain only letters, digits, and hyphens. Read a candidate name and print 'valid' or 'invalid'.",
    language: "python",
    difficulty: "Medium",
    topic: "Planning & Configuring",
    starterCode: "name = input().strip()\n# Print 'valid' or 'invalid'\n",
    examples: ["my-bucket-1  ->  valid", "My_Bucket  ->  invalid"],
    constraints: ["Allowed: a-z, 0-9, hyphen; length 3-63"],
    testCases: [
      { name: "Valid", input: "my-bucket-1\n", expectedOutput: "valid" },
      { name: "Uppercase", input: "MyBucket\n", expectedOutput: "invalid" },
      { name: "Too short", input: "ab\n", expectedOutput: "invalid" },
      {
        name: "Underscore",
        input: "my_bucket\n",
        expectedOutput: "invalid",
        hidden: true,
      },
    ],
    hints: [
      "Check length with 3 <= len(name) <= 63.",
      "Use a check like all(c.islower() or c.isdigit() or c == '-' for c in name).",
    ],
    timeLimitSeconds: 600,
    orderIndex: 5,
  },
  {
    slug: "azure-tag-parser",
    certSlug: "az-900",
    title: "Azure Resource Tag Counter",
    description:
      "Resources are tagged 'key=value', one per line, ending with a blank line. Count how many tags have the key 'env'. Print the count.",
    language: "python",
    difficulty: "Easy",
    topic: "Security & Governance",
    starterCode:
      "import sys\ncount = 0\nfor line in sys.stdin:\n    line = line.rstrip('\\n')\n    if line == '':\n        break\n    # Your code here\nprint(count)\n",
    examples: ["env=prod, owner=me, env=dev  ->  2"],
    constraints: ["Tags are 'key=value' strings"],
    testCases: [
      {
        name: "Two env tags",
        input: "env=prod\nowner=me\nenv=dev\n\n",
        expectedOutput: "2",
      },
      {
        name: "No env tags",
        input: "owner=me\ncost=100\n\n",
        expectedOutput: "0",
      },
    ],
    hints: [
      "Split each line on '=' and inspect the key.",
      "Increment when the key equals 'env'.",
    ],
    timeLimitSeconds: 0,
    orderIndex: 6,
  },
  {
    slug: "vm-rightsizing",
    certSlug: "az-900",
    title: "VM Right-Sizing Recommendation",
    description:
      "Given peak CPU % over the last week, recommend an action. Input is one integer. Print 'downsize' if under 20, 'upsize' if over 80, otherwise 'keep'.",
    language: "javascript",
    difficulty: "Easy",
    topic: "Pricing & SLAs",
    starterCode: "const cpu = parseInt(readLine());\n// Print the recommendation\n",
    examples: ["10  ->  downsize", "90  ->  upsize", "50  ->  keep"],
    constraints: ["0 <= cpu <= 100"],
    testCases: [
      { name: "Low", input: "10\n", expectedOutput: "downsize" },
      { name: "High", input: "90\n", expectedOutput: "upsize" },
      { name: "Mid", input: "50\n", expectedOutput: "keep" },
      { name: "Boundary", input: "20\n", expectedOutput: "keep", hidden: true },
    ],
    hints: [
      "Use if/else if/else on the cpu value.",
      "Boundaries 20 and 80 are inclusive in the 'keep' band.",
    ],
    timeLimitSeconds: 0,
    orderIndex: 7,
  },
  {
    slug: "queue-backlog",
    certSlug: "aws-saa-c03",
    title: "SQS Backlog Drain Time",
    description:
      "Estimate how many minutes to drain an SQS queue. Input: number of messages, consumers, messages processed per consumer per minute. Print the whole number of minutes (rounded up) to empty the queue.",
    language: "python",
    difficulty: "Medium",
    topic: "Resilient Architecture",
    starterCode:
      "import math\nmessages = int(input())\nconsumers = int(input())\nrate = int(input())\n# Print minutes to drain (rounded up)\n",
    examples: ["1000 msgs, 5 consumers, 20/min  ->  10"],
    constraints: ["consumers >= 1", "rate >= 1"],
    testCases: [
      { name: "Even", input: "1000\n5\n20\n", expectedOutput: "10" },
      { name: "Round up", input: "1050\n5\n20\n", expectedOutput: "11" },
      { name: "Single consumer", input: "60\n1\n20\n", expectedOutput: "3", hidden: true },
    ],
    hints: [
      "Throughput per minute = consumers * rate.",
      "Use math.ceil(messages / throughput).",
    ],
    timeLimitSeconds: 900,
    orderIndex: 8,
  },
  {
    slug: "log-error-grep",
    certSlug: "gcp-ace",
    title: "Count ERROR Log Lines",
    description:
      "Cloud Logging exports a log file on standard input. Count the number of lines that contain the word ERROR (case sensitive) and print the count.",
    language: "python",
    difficulty: "Easy",
    topic: "Operations & Access",
    starterCode:
      "import sys\n# Count lines containing ERROR from stdin and print the count\n",
    examples: ["INFO ok / ERROR bad / ERROR oops  ->  2"],
    constraints: ["Case-sensitive match of ERROR"],
    testCases: [
      {
        name: "Two errors",
        input: "INFO ok\nERROR bad\nERROR oops\n",
        expectedOutput: "2",
      },
      {
        name: "No errors",
        input: "INFO ok\nWARN slow\n",
        expectedOutput: "0",
      },
    ],
    hints: [
      "Iterate over sys.stdin and test if 'ERROR' is in each line.",
      "count = sum(1 for line in sys.stdin if 'ERROR' in line); print(count)",
    ],
    timeLimitSeconds: 0,
    orderIndex: 9,
  },
  {
    slug: "dynamo-partition-key",
    certSlug: "aws-saa-c03",
    title: "Hot Partition Detector",
    description:
      "Given access counts per DynamoDB partition key (one integer per line, blank line ends input), a partition is 'hot' if it receives more than 2x the average. Print how many hot partitions exist.",
    language: "python",
    difficulty: "Hard",
    topic: "High-Performing Architecture",
    starterCode:
      "import sys\ncounts = []\nfor line in sys.stdin:\n    line = line.strip()\n    if line == '':\n        break\n    counts.append(int(line))\n# Print number of hot partitions (> 2x average)\n",
    examples: ["10 10 10 50  ->  1 (50 > 2x avg of 20)"],
    constraints: ["At least one partition"],
    testCases: [
      {
        name: "One hot",
        input: "10\n10\n10\n50\n\n",
        expectedOutput: "1",
      },
      {
        name: "None hot",
        input: "10\n12\n11\n9\n\n",
        expectedOutput: "0",
      },
      {
        name: "Two hot",
        input: "1\n1\n1\n1\n20\n20\n\n",
        expectedOutput: "2",
        hidden: true,
      },
    ],
    hints: [
      "Average = sum(counts) / len(counts).",
      "Count values where value > 3 * average.",
    ],
    timeLimitSeconds: 900,
    orderIndex: 10,
  },
  {
    slug: "blue-green-router",
    certSlug: "gcp-ace",
    title: "Blue-Green Traffic Split",
    description:
      "You shift traffic from blue to green in 10% steps. Input is the current green percentage (multiple of 10). Print the next step's green percentage, capped at 100.",
    language: "javascript",
    difficulty: "Easy",
    topic: "Deploying & Implementing",
    starterCode: "const green = parseInt(readLine());\n// Print the next green percentage\n",
    examples: ["0 -> 10", "90 -> 100", "100 -> 100"],
    constraints: ["0 <= green <= 100, multiple of 10"],
    testCases: [
      { name: "Start", input: "0\n", expectedOutput: "10" },
      { name: "Near end", input: "90\n", expectedOutput: "100" },
      { name: "Capped", input: "100\n", expectedOutput: "100" },
    ],
    hints: ["Add 10, then cap with Math.min(100, ...).", "Print the result."],
    timeLimitSeconds: 0,
    orderIndex: 11,
  },
];

export const LABS: SeedLab[] = [
  {
    slug: "highly-available-web-app",
    certSlug: "aws-saa-c03",
    title: "Highly Available Web Application",
    description:
      "Architect a resilient web tier on AWS. Spread compute across two Availability Zones behind a load balancer, with a managed database backing the application.",
    provider: "AWS",
    difficulty: "Medium",
    goal: "Build a multi-AZ, load-balanced web application with a managed database.",
    requiredComponents: ["VPC", "ALB", "EC2", "RDS"],
    tasks: [
      {
        id: "vpc",
        title: "Create a VPC",
        description: "Every AWS network starts with a VPC to host your resources.",
        hint: "Drag a VPC component onto the canvas.",
        rules: [{ type: "component_exists", componentType: "VPC" }],
      },
      {
        id: "alb",
        title: "Add an Application Load Balancer",
        description: "Distribute incoming traffic across instances.",
        hint: "Drag a Load Balancer onto the canvas.",
        rules: [{ type: "component_exists", componentType: "ALB" }],
      },
      {
        id: "two-ec2",
        title: "Run two EC2 instances",
        description: "Place compute in two AZs for high availability.",
        hint: "Add at least two EC2 components.",
        rules: [{ type: "component_count", componentType: "EC2", count: 2 }],
      },
      {
        id: "alb-ec2",
        title: "Connect the ALB to your EC2 instances",
        description: "The load balancer must route to compute.",
        hint: "Drag from the Load Balancer's handle to each EC2 instance.",
        rules: [{ type: "edge_exists", fromType: "ALB", toType: "EC2" }],
      },
      {
        id: "rds",
        title: "Attach a managed database",
        description: "Add an RDS instance and connect EC2 to it.",
        hint: "Add RDS, then draw an edge from an EC2 instance to it.",
        rules: [
          { type: "component_exists", componentType: "RDS" },
          { type: "edge_exists", fromType: "EC2", toType: "RDS" },
        ],
      },
    ],
    guideUrl:
      "https://docs.aws.amazon.com/whitepapers/latest/web-application-hosting-best-practices/an-aws-cloud-architecture-for-web-hosting.html",
    orderIndex: 0,
  },
  {
    slug: "serverless-image-pipeline",
    certSlug: "aws-saa-c03",
    title: "Serverless Image Processing Pipeline",
    description:
      "Build an event-driven pipeline: images land in S3, trigger a Lambda function, and metadata is stored in DynamoDB.",
    provider: "AWS",
    difficulty: "Medium",
    goal: "Create an S3 -> Lambda -> DynamoDB serverless pipeline.",
    requiredComponents: ["S3", "Lambda", "DynamoDB"],
    tasks: [
      {
        id: "s3",
        title: "Add an S3 bucket",
        description: "Images are uploaded here.",
        hint: "Drag an S3 Bucket onto the canvas.",
        rules: [{ type: "component_exists", componentType: "S3" }],
      },
      {
        id: "lambda",
        title: "Add a Lambda function",
        description: "Processes each uploaded image.",
        hint: "Drag a Lambda function onto the canvas.",
        rules: [{ type: "component_exists", componentType: "Lambda" }],
      },
      {
        id: "s3-lambda",
        title: "Trigger Lambda from S3",
        description: "Connect the bucket to the function.",
        hint: "Draw an edge from S3 to Lambda.",
        rules: [{ type: "edge_exists", fromType: "S3", toType: "Lambda" }],
      },
      {
        id: "ddb",
        title: "Store metadata in DynamoDB",
        description: "Add DynamoDB and connect Lambda to it.",
        hint: "Add DynamoDB, then draw an edge from Lambda to it.",
        rules: [
          { type: "component_exists", componentType: "DynamoDB" },
          { type: "edge_exists", fromType: "Lambda", toType: "DynamoDB" },
        ],
      },
    ],
    guideUrl:
      "https://docs.aws.amazon.com/lambda/latest/dg/with-s3-example.html",
    orderIndex: 1,
  },
  {
    slug: "secure-three-tier",
    certSlug: "aws-saa-c03",
    title: "Secure Three-Tier Architecture",
    description:
      "Design a classic three-tier app: a load-balanced web tier, an application tier, and a database tier, all inside a VPC.",
    provider: "AWS",
    difficulty: "Hard",
    goal: "Build a three-tier architecture with web, app, and data layers in a VPC.",
    requiredComponents: ["VPC", "ALB", "EC2", "RDS"],
    tasks: [
      {
        id: "vpc",
        title: "Establish the VPC boundary",
        description: "Contain all tiers within a single VPC.",
        hint: "Drag a VPC onto the canvas.",
        rules: [{ type: "component_exists", componentType: "VPC" }],
      },
      {
        id: "web",
        title: "Load-balanced web tier",
        description: "ALB in front of web instances.",
        hint: "Add a Load Balancer and connect it to your EC2 instances.",
        rules: [
          { type: "component_exists", componentType: "ALB" },
          { type: "edge_exists", fromType: "ALB", toType: "EC2" },
        ],
      },
      {
        id: "app",
        title: "Application tier",
        description: "Run at least two EC2 instances for the app layer.",
        hint: "Add at least two EC2 instances.",
        rules: [{ type: "component_count", componentType: "EC2", count: 2 }],
      },
      {
        id: "data",
        title: "Database tier",
        description: "Connect the app tier to RDS.",
        hint: "Add RDS and draw an edge from an EC2 instance to it.",
        rules: [
          { type: "component_exists", componentType: "RDS" },
          { type: "edge_exists", fromType: "EC2", toType: "RDS" },
        ],
      },
    ],
    guideUrl:
      "https://docs.aws.amazon.com/whitepapers/latest/serverless-multi-tier-architectures-api-gateway-lambda/three-tier-architecture-overview.html",
    orderIndex: 2,
  },
  {
    slug: "gcp-web-app",
    certSlug: "gcp-ace",
    title: "Scalable Web App on Google Cloud",
    description:
      "Deploy a containerized web app on Cloud Run, backed by Cloud SQL, with static assets served from Cloud Storage.",
    provider: "Google Cloud",
    difficulty: "Medium",
    goal: "Run a Cloud Run service with Cloud SQL and Cloud Storage.",
    requiredComponents: ["VPC", "CloudRun", "CloudSQL", "CloudStorage"],
    tasks: [
      {
        id: "vpc",
        title: "Create a VPC network",
        description: "Private networking for your resources.",
        hint: "Drag a VPC Network onto the canvas.",
        rules: [{ type: "component_exists", componentType: "VPC" }],
      },
      {
        id: "run",
        title: "Deploy a Cloud Run service",
        description: "Serverless containers for your app.",
        hint: "Drag a Cloud Run service onto the canvas.",
        rules: [{ type: "component_exists", componentType: "CloudRun" }],
      },
      {
        id: "sql",
        title: "Connect to Cloud SQL",
        description: "Add Cloud SQL and connect Cloud Run to it.",
        hint: "Add Cloud SQL, then draw an edge from Cloud Run to it.",
        rules: [
          { type: "component_exists", componentType: "CloudSQL" },
          { type: "edge_exists", fromType: "CloudRun", toType: "CloudSQL" },
        ],
      },
      {
        id: "storage",
        title: "Serve assets from Cloud Storage",
        description: "Add a Cloud Storage bucket and wire it to Cloud Run.",
        hint: "Add Cloud Storage, then draw an edge from Cloud Run to it.",
        rules: [
          { type: "component_exists", componentType: "CloudStorage" },
          { type: "edge_exists", fromType: "CloudRun", toType: "CloudStorage" },
        ],
      },
    ],
    guideUrl: "https://cloud.google.com/run/docs/quickstarts/deploy-container",
    orderIndex: 3,
  },
  {
    slug: "azure-vm-app",
    certSlug: "az-900",
    title: "Azure Virtual Machine Web App",
    description:
      "Stand up a basic Azure deployment: a virtual network, virtual machines behind a load balancer, and Azure SQL Database.",
    provider: "Azure",
    difficulty: "Easy",
    goal: "Deploy load-balanced VMs with an Azure SQL backend inside a VNet.",
    requiredComponents: ["VNet", "LoadBalancer", "VM", "SQLDatabase"],
    tasks: [
      {
        id: "vnet",
        title: "Create a Virtual Network",
        description: "All resources live inside the VNet.",
        hint: "Drag a Virtual Network onto the canvas.",
        rules: [{ type: "component_exists", componentType: "VNet" }],
      },
      {
        id: "lb",
        title: "Add a Load Balancer",
        description: "Distribute traffic to VMs.",
        hint: "Drag a Load Balancer onto the canvas.",
        rules: [{ type: "component_exists", componentType: "LoadBalancer" }],
      },
      {
        id: "vms",
        title: "Run two Virtual Machines",
        description: "Provide redundancy with two VMs.",
        hint: "Add at least two Virtual Machines.",
        rules: [{ type: "component_count", componentType: "VM", count: 2 }],
      },
      {
        id: "lb-vm",
        title: "Connect Load Balancer to VMs",
        description: "Route incoming traffic to compute.",
        hint: "Draw an edge from the Load Balancer to each VM.",
        rules: [{ type: "edge_exists", fromType: "LoadBalancer", toType: "VM" }],
      },
      {
        id: "sql",
        title: "Attach Azure SQL Database",
        description: "Connect the VMs to a managed database.",
        hint: "Add Azure SQL, then draw an edge from a VM to it.",
        rules: [
          { type: "component_exists", componentType: "SQLDatabase" },
          { type: "edge_exists", fromType: "VM", toType: "SQLDatabase" },
        ],
      },
    ],
    guideUrl:
      "https://learn.microsoft.com/en-us/azure/architecture/reference-architectures/n-tier/n-tier-sql-server",
    orderIndex: 4,
  },
];
