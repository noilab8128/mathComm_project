/* eslint-disable */
// @ts-nocheck
import React from "react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Problem } from "../types";
import { Input } from "@/components/ui/input";
import { CardTitle } from "@/components/ui/card";

interface ProblemFiltersProps {
    totalCount: number;
    viewMode: "ladders" | "list" | "grid" | "learning-path";
    setViewMode: (mode: "ladders" | "list" | "grid" | "learning-path") => void;
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    filterCategory: string;
    setFilterCategory: (category: string) => void;
    filterDifficulty: string;
    setFilterDifficulty: (value: string) => void;
    filterStatus: string;
    setFilterStatus: (value: string) => void;
    sortBy: "newest" | "oldest" | "difficulty_asc" | "difficulty_desc";
    setSortBy: (sort: "newest" | "oldest" | "difficulty_asc" | "difficulty_desc") => void;
    categories: any;
}

export function ProblemFilters({
    totalCount,
    viewMode,
    setViewMode,
    searchQuery,
    setSearchQuery,
    filterCategory,
    setFilterCategory,
    filterDifficulty,
    setFilterDifficulty,
    filterStatus,
    setFilterStatus,
    sortBy,
    setSortBy,
    categories
}: ProblemFiltersProps) {
    return (
        <>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <CardTitle className="text-lg font-semibold text-slate-800">
                        Problem List
                        <span className="ml-2 text-sm font-normal text-slate-500">
                            ({totalCount} main problems)
                        </span>
                    </CardTitle>

                    {/* View Mode Switcher */}
                    <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                        <button
                            onClick={() => setViewMode("ladders")}
                            className={`px-3 py-1 text-xs font-medium rounded transition-all ${viewMode === "ladders"
                                ? "bg-slate-900 text-white shadow-sm"
                                : "text-slate-600 hover:text-slate-800"
                                }`}
                        >
                            Ladders
                        </button>
                        <button
                            onClick={() => setViewMode("list")}
                            className={`px-3 py-1 text-xs font-medium rounded transition-all ${viewMode === "list"
                                ? "bg-slate-900 text-white shadow-sm"
                                : "text-slate-600 hover:text-slate-800"
                                }`}
                        >
                            List
                        </button>
                        <button
                            onClick={() => setViewMode("learning-path")}
                            className={`px-3 py-1 text-xs font-medium rounded transition-all ${viewMode === "learning-path"
                                ? "bg-slate-900 text-white shadow-sm"
                                : "text-slate-600 hover:text-slate-800"
                                }`}
                        >
                            Learning path
                        </button>
                    </div>
                </div>
            </div>
            {/* Search, filters and sort on one line */}
            <div className="flex items-center gap-2 flex-wrap mt-3">
                <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, text, code or number (AL-B26-0000234, P-000238)"
                    aria-label="Search problems by title, text or ID"
                    className="h-9 flex-1 min-w-[220px] p-2 border border-slate-300 rounded-md focus:ring-slate-400 focus:border-slate-400"
                />

                <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="h-9 px-2 border border-slate-300 rounded-md focus:ring-slate-400 focus:border-slate-400 text-sm"
                >
                    <option value="all">All Categories</option>
                    <option value="algebra">Algebra</option>
                    <option value="geometry">Geometry</option>
                    <option value="calculus">Calculus</option>
                    <option value="analysis">Analysis</option>
                    <option value="number theory">Number Theory</option>
                    <option value="combinatorics">Combinatorics</option>
                </select>

                <Select value={sortBy} onValueChange={(value: "newest" | "oldest" | "difficulty_asc" | "difficulty_desc") => setSortBy(value)}>
                    <SelectTrigger className="w-[180px] h-9">
                        <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="newest">Newest First</SelectItem>
                        <SelectItem value="oldest">Oldest First</SelectItem>
                        <SelectItem value="difficulty_asc">Difficulty (Low to High)</SelectItem>
                        <SelectItem value="difficulty_desc">Difficulty (High to Low)</SelectItem>
                    </SelectContent>
                </Select>

                <select
                    value={filterDifficulty}
                    onChange={(e) => setFilterDifficulty(e.target.value)}
                    className="h-9 px-2 border border-slate-300 rounded-md focus:ring-slate-400 focus:border-slate-400 text-sm"
                >
                    <option value="all">All Difficulties</option>
                    <option value="easy">Easy (1-3)</option>
                    <option value="medium">Medium (4-6)</option>
                    <option value="hard">Hard (7-9)</option>
                    <option value="olympic">Olympic (10)</option>
                </select>

                <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="h-9 px-2 border border-slate-300 rounded-md focus:ring-slate-400 focus:border-slate-400 text-sm"
                >
                    <option value="all">All Statuses</option>
                    <option value="pending-review">Pending AI Review</option>
                </select>
            </div>
        </>
    );
}
