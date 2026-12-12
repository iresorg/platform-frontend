import { type Publication } from "@/lib/security";
import Link from "next/link";

export function ReviewContent({ review, incident }: { review: Publication; incident?: string | null }) {
  return (
    <div className="space-y-3 text-sm">
      <header className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-semibold">{review.title}</h3>
        <span className="rounded-md bg-muted px-2 py-1 text-xs">{review.severity_word}</span>
      </header>
      <h4 className="font-semibold">What we found</h4>
      <p className="whitespace-pre-wrap">{review.summary}</p>
      {review.actions.length > 0 && (
        <>
          <h4 className="font-semibold">What you should do</h4>
          <ol className="list-decimal space-y-2 pl-5">
            {review.actions.map((a, i) => (
              <li key={i}>
                {a.device && <strong>{a.device} · </strong>}
                {a.text} {a.deadline && <span className="text-muted-foreground"> · Due {a.deadline}</span>}
              </li>
            ))}
          </ol>
        </>
      )}
      {incident && (
        <Link className="inline-block text-primary underline" href={"/portal/incidents/" + incident}>
          View related incident
        </Link>
      )}
    </div>
  );
}
