"use client";

// Date of birth and country, asked before an account is made (src/lib/ageGate.ts). Neutral on purpose: no default date
// and no hint of the minimum age, so the answer is not steered.
import React from "react";
import { COUNTRIES } from "@/lib/ageGate";

export type AgeFieldsValue = { year: string; month: string; day: string; country: string };
export const EMPTY_AGE_FIELDS: AgeFieldsValue = { year: "", month: "", day: "", country: "" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** { year, month, day } numbers for the API (checkAge() rejects anything incomplete) */
export function birthDateOf(v: AgeFieldsValue) {
    return { year: Number(v.year), month: Number(v.month), day: Number(v.day) };
}

export function ageFieldsComplete(v: AgeFieldsValue): boolean {
    return Boolean(v.year && v.month && v.day && v.country);
}

export default function AgeFields({
    value,
    onChange,
    idPrefix,
    selectClassName,
}: {
    value: AgeFieldsValue;
    onChange: (v: AgeFieldsValue) => void;
    idPrefix: string;
    selectClassName: string;
}) {
    const thisYear = new Date().getFullYear();
    const years = Array.from({ length: 101 }, (_, i) => thisYear - i);
    const set = (k: keyof AgeFieldsValue) => (e: React.ChangeEvent<HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value });

    return (
        <div className="space-y-4">
            <fieldset>
                <legend className="mb-1.5 block text-sm font-medium text-slate-700">Date of birth</legend>
                <div className="grid grid-cols-[1.4fr_1fr_1.2fr] gap-2">
                    <select id={`${idPrefix}-month`} aria-label="Month" value={value.month} onChange={set("month")} className={selectClassName} required>
                        <option value="">Month</option>
                        {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                    </select>
                    <select id={`${idPrefix}-day`} aria-label="Day" value={value.day} onChange={set("day")} className={selectClassName} required>
                        <option value="">Day</option>
                        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                    <select id={`${idPrefix}-year`} aria-label="Year" value={value.year} onChange={set("year")} className={selectClassName} required>
                        <option value="">Year</option>
                        {years.map((y) => <option key={y} value={y}>{y}</option>)}
                    </select>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">Only used to check your age. We do not keep it.</p>
            </fieldset>
            <div>
                <label htmlFor={`${idPrefix}-country`} className="mb-1.5 block text-sm font-medium text-slate-700">Where do you live?</label>
                <select id={`${idPrefix}-country`} value={value.country} onChange={set("country")} className={selectClassName} required>
                    <option value="">Select a country…</option>
                    {COUNTRIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
            </div>
        </div>
    );
}
