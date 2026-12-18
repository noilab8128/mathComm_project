/* eslint-disable */
// @ts-nocheck
import React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Database, RefreshCw } from "lucide-react";

interface ProblemHeaderProps {
    isDbConnected: boolean;
    onSync: () => void;
    onExport: () => void;
    onNewProblem: () => void;
    onManageLinks: () => void;
    isLoadingFromDb: boolean;
}

export function ProblemHeader({
    isDbConnected,
    onSync,
    onExport,
    onNewProblem,
    onManageLinks,
    isLoadingFromDb
}: ProblemHeaderProps) {
    return (
        <>
            {/* One line: the top bar already names the page, so no large title here */}
            <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                    <p className="text-sm text-slate-500">Create, edit, and manage math problems</p>
                    {/* DB Connection Status */}
                    <div className="flex items-center gap-2">
                        {isLoadingFromDb ? (
                            <Badge variant="outline" className="gap-1">
                                <RefreshCw className="h-3 w-3 animate-spin" />
                                Loading from DB...
                            </Badge>
                        ) : isDbConnected ? (
                            <Badge className="gap-1 bg-green-600 text-[10px]">
                                <Database className="h-3 w-3" />
                                Connected to Supabase
                            </Badge>
                        ) : (
                            <Badge variant="secondary" className="gap-1">
                                <Database className="h-3 w-3" />
                                Local Mode
                            </Badge>
                        )}
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2">
                    <Button
                        onClick={onSync}
                        variant="outline"
                        size="sm"
                        disabled={isLoadingFromDb}
                        className="gap-1"
                    >
                        <RefreshCw className={`h-4 w-4 ${isLoadingFromDb ? 'animate-spin' : ''}`} />
                        Sync from DB
                    </Button>
                    <Button
                        onClick={onExport}
                        variant="outline"
                        size="sm"
                        className="gap-1"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </Button>
                    <Button
                        onClick={onNewProblem}
                        className="bg-slate-900 hover:bg-slate-800 text-white gap-2"
                        size="sm"
                    >
                        <span className="text-lg leading-none">+</span>
                        New Problem
                    </Button>
                    <Button onClick={onManageLinks} variant="outline" className="gap-2" size="sm">
                        🔗 Manage Links
                    </Button>
                </div>
            </header>
        </>
    );
}
