// Structured data for search engines. A JSON-LD block is data, not a script the browser runs,
// so the Content Security Policy does not block it. "<" is escaped so text can never close the tag.
export default function JsonLd({ data }: { data: object }) {
    return (
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
        />
    );
}
