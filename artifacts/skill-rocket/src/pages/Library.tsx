import React, { useState } from "react";
import { 
  useListLearningSources,
  useSearchContent,
  getListLearningSourcesQueryKey
} from "@workspace/api-client-react";
import { 
  Search, 
  BookOpen, 
  ExternalLink,
  Loader2,
  FileText,
  Target
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export default function Library() {
  const [query, setQuery] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  
  const { data: sources, isLoading: sourcesLoading } = useListLearningSources({
    query: {
      queryKey: getListLearningSourcesQueryKey()
    }
  });

  const searchContent = useSearchContent();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    
    setHasSearched(true);
    searchContent.mutate({
      data: { query }
    });
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-10 text-center max-w-3xl mx-auto">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-100 text-blue-600 mb-6">
          <BookOpen className="w-8 h-8" />
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-4">
          Knowledge Base
        </h1>
        <p className="text-lg text-slate-500">
          Search across thousands of indexed concepts, official documentation, and best practices to resolve your weak spots.
        </p>
      </div>

      <div className="max-w-3xl mx-auto mb-16">
        <form onSubmit={handleSearch} className="relative flex items-center shadow-lg rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2 overflow-hidden focus-within:ring-2 focus-within:ring-blue-600 transition-all">
          <Search className="w-6 h-6 text-slate-400 ml-4 absolute pointer-events-none" />
          <input 
            type="text"
            className="flex-1 bg-transparent border-0 h-14 pl-14 pr-4 focus:ring-0 focus:outline-none text-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            placeholder="Search for concepts like 'S3 lifecycle policies' or 'Azure RBAC'..." 
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button 
            type="submit" 
            size="lg" 
            className="rounded-full px-8 bg-blue-600 hover:bg-blue-700 h-12"
            disabled={searchContent.isPending || !query.trim()}
          >
            {searchContent.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : "Search"}
          </Button>
        </form>
      </div>

      {!hasSearched ? (
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-6">Indexed Sources</h2>
          {sourcesLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-40 rounded-xl" />)}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {sources?.map(source => (
                <Card key={source.id} className="shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="p-6 flex flex-col h-full">
                    <div className="flex justify-between items-start mb-4">
                      <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600">
                        <FileText className="w-5 h-5" />
                      </div>
                      <Badge variant="secondary" className="bg-slate-100">{source.provider}</Badge>
                    </div>
                    <h3 className="font-bold text-slate-900 mb-2">{source.name}</h3>
                    <p className="text-sm text-slate-500 mb-4 flex-1 line-clamp-2">{source.description}</p>
                    <div className="flex items-center justify-between text-sm mt-auto pt-4 border-t border-slate-100">
                      <span className="text-slate-400">{source.chunkCount?.toLocaleString() || 0} chunks indexed</span>
                      {source.url && (
                        <a href={source.url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
                          View Source <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6 max-w-4xl mx-auto">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-blue-600" /> Search Results
          </h2>
          
          {searchContent.isPending ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
            </div>
          ) : searchContent.data && searchContent.data.length > 0 ? (
            <div className="space-y-6">
              {searchContent.data.map((chunk, idx) => (
                <Card key={idx} className="shadow-sm overflow-hidden">
                  <div className="bg-slate-50 px-6 py-3 border-b border-slate-100 flex justify-between items-center text-sm">
                    <span className="font-medium text-slate-600 flex items-center gap-2">
                      <FileText className="w-4 h-4" /> {chunk.sourceName}
                    </span>
                    <Badge variant="outline" className="bg-white">{chunk.topic}</Badge>
                  </div>
                  <CardContent className="p-6">
                    <h3 className="font-bold text-lg text-slate-900 mb-3">{chunk.title}</h3>
                    <p className="text-slate-700 leading-relaxed prose prose-sm max-w-none">
                      {chunk.content}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-20 bg-slate-50 rounded-2xl border border-dashed">
              <Search className="w-10 h-10 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-slate-900 mb-1">No matches found</h3>
              <p className="text-slate-500">Try rephrasing your search query.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
