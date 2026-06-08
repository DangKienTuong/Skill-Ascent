import React, { useState } from "react";
import { Link } from "wouter";
import { 
  useListCertifications,
  getListCertificationsQueryKey
} from "@workspace/api-client-react";
import { Search, Filter, Rocket, Clock, Target } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function Certifications() {
  const [search, setSearch] = useState("");
  const [provider, setProvider] = useState<string>("all");
  const [level, setLevel] = useState<string>("all");

  const { data: certs, isLoading } = useListCertifications(
    { 
      search: search || undefined, 
      provider: provider !== "all" ? provider : undefined, 
      level: level !== "all" ? level : undefined 
    },
    {
      query: {
        queryKey: getListCertificationsQueryKey({ search, provider, level })
      }
    }
  );

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-2">
          Certification Catalog
        </h1>
        <p className="text-slate-500">Find your next mission and start preparing.</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input 
            placeholder="Search certifications by code or name..." 
            className="pl-9 h-11"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-4">
          <Select value={provider} onValueChange={setProvider}>
            <SelectTrigger className="w-[160px] h-11">
              <SelectValue placeholder="Provider" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Providers</SelectItem>
              <SelectItem value="Microsoft">Microsoft Azure</SelectItem>
              <SelectItem value="Amazon">AWS</SelectItem>
              <SelectItem value="Google">Google Cloud</SelectItem>
            </SelectContent>
          </Select>
          <Select value={level} onValueChange={setLevel}>
            <SelectTrigger className="w-[160px] h-11">
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              <SelectItem value="Beginner">Beginner</SelectItem>
              <SelectItem value="Intermediate">Intermediate</SelectItem>
              <SelectItem value="Advanced">Advanced</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} className="shadow-sm">
              <CardHeader>
                <Skeleton className="h-6 w-24 mb-2" />
                <Skeleton className="h-5 w-full" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-16 w-full mb-4" />
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-5 w-20" />
                </div>
              </CardContent>
              <CardFooter>
                <Skeleton className="h-10 w-full" />
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : certs?.length === 0 ? (
        <div className="text-center py-20 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed">
          <Target className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900 mb-1">No certifications found</h3>
          <p className="text-slate-500">Try adjusting your search filters.</p>
          <Button variant="outline" className="mt-4" onClick={() => {
            setSearch("");
            setProvider("all");
            setLevel("all");
          }}>Clear Filters</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {certs?.map(cert => (
            <Card key={cert.id} className="shadow-sm hover:shadow-md transition-all flex flex-col">
              <CardHeader>
                <div className="flex justify-between items-start mb-2">
                  <Badge variant="outline" className="font-mono text-xs bg-slate-50 text-blue-700 border-blue-200">
                    {cert.code}
                  </Badge>
                  <span className="text-xs font-medium text-slate-500 px-2 py-1 bg-slate-100 rounded-full">
                    {cert.provider}
                  </span>
                </div>
                <CardTitle className="text-lg leading-tight">{cert.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-3 mb-4">
                  {cert.description}
                </p>
                <div className="flex items-center gap-4 text-xs font-medium text-slate-500">
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {cert.examDurationMinutes}m
                  </div>
                  <div className="flex items-center gap-1">
                    <Target className="w-3.5 h-3.5" />
                    {cert.level}
                  </div>
                </div>
              </CardContent>
              <CardFooter className="pt-0">
                <Link href={`/certifications/${cert.id}`} className="w-full">
                  <Button className="w-full" variant="outline">
                    View Details
                  </Button>
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
