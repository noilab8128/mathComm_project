"use client";
// A problem statement on a public page. Unlike MathPreview, the text is in the server HTML (search engines
// read it); MathJax then typesets any LaTeX in the browser.
import React, { useEffect, useRef } from "react";
import { latexToHtml } from "@/lib/latexHtml";
import { loadMathJax } from "@/components/MathPreview";

export default function StatementText({ text, className }: { text: string; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const html = latexToHtml(text);
    const hasMath = /\$|\\\(|\\\[|\\[a-zA-Z]+|[\^_]/.test(text);

    useEffect(() => {
        if (!hasMath || !ref.current) return;
        let disposed = false;
        loadMathJax()
            .then(() => {
                if (!disposed && ref.current && window.MathJax) return window.MathJax.typesetPromise?.([ref.current]);
            })
            .catch(() => {
                /* the plain text stays readable */
            });
        return () => {
            disposed = true;
        };
    }, [html, hasMath]);

    return <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
