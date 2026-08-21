import React from "react";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { 
  Rocket, 
  LayoutDashboard, 
  Award, 
  BookOpen, 
  Users, 
  LogOut,
  Menu,
  ChevronDown,
  UserCircle,
  Bot,
  Map,
  Code2,
  Network,
  UploadCloud
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useGetMe } from "@workspace/api-client-react";

interface AppShellProps {
  children: React.ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  const { user: clerkUser } = useUser();
  const { data: dbUser } = useGetMe();

  const isManager = dbUser?.role === "manager";

  const navigation = [
    { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { name: "Learning Journey", href: "/journey", icon: Map },
    { name: "AI Coach", href: "/coach", icon: Bot },
    { name: "Certifications", href: "/certifications", icon: Award },
    { name: "Coding Challenges", href: "/coding", icon: Code2 },
    { name: "Lab Simulations", href: "/labs", icon: Network },
    { name: "Library", href: "/library", icon: BookOpen },
    ...(isManager ? [{ name: "Team Readiness", href: "/team", icon: Users }] : []),
    ...(isManager
      ? [{ name: "Content Sources", href: "/content-sources", icon: UploadCloud }]
      : []),
    { name: "Profile", href: "/profile", icon: UserCircle },
  ];

  const NavLinks = () => (
    <>
      {navigation.map((item) => {
        const isActive = location === item.href || location.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link 
            key={item.name} 
            href={item.href}
            className={`flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
              isActive 
                ? "bg-primary text-primary-foreground font-medium" 
                : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            }`}
          >
            <Icon className="w-5 h-5" />
            {item.name}
          </Link>
        );
      })}
    </>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between p-4 border-b bg-card">
        <div className="flex items-center gap-2">
          <Rocket className="w-6 h-6 text-primary" />
          <span className="font-bold text-lg tracking-tight">Skills Rocket</span>
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-2">
              <Menu className="w-6 h-6" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 bg-sidebar border-r-sidebar-border text-sidebar-foreground p-0 flex flex-col">
            <div className="p-6 flex items-center gap-2 border-b border-sidebar-border">
              <Rocket className="w-8 h-8 text-primary" />
              <span className="font-bold text-xl tracking-tight">Skills Rocket</span>
            </div>
            <nav className="flex-1 px-4 py-6 space-y-1">
              <NavLinks />
            </nav>
          </SheetContent>
        </Sheet>
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-sidebar border-r border-sidebar-border text-sidebar-foreground shrink-0">
        <div className="p-6 flex items-center gap-2 border-b border-sidebar-border">
          <Rocket className="w-8 h-8 text-primary" />
          <span className="font-bold text-xl tracking-tight">Skills Rocket</span>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-1">
          <NavLinks />
        </nav>

        <div className="p-4 border-t border-sidebar-border">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 w-full p-2 rounded-md hover:bg-sidebar-accent transition-colors text-left">
                <Avatar className="w-9 h-9 border border-sidebar-border">
                  <AvatarImage src={clerkUser?.imageUrl} />
                  <AvatarFallback className="bg-primary/20 text-primary">
                    {clerkUser?.firstName?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {clerkUser?.fullName || "User"}
                  </p>
                  <p className="text-xs text-sidebar-foreground/60 truncate">
                    {clerkUser?.primaryEmailAddress?.emailAddress}
                  </p>
                </div>
                <ChevronDown className="w-4 h-4 text-sidebar-foreground/50" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>My Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem 
                className="text-destructive focus:bg-destructive/10 cursor-pointer"
                onClick={() => signOut({ redirectUrl: "/" })}
              >
                <LogOut className="w-4 h-4 mr-2" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
