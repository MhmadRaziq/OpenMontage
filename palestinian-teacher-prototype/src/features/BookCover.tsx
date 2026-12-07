import { Icon } from "../components";

export function BookCover({ subject, label, grade }: { subject: string; label: string; grade?: number }) {
  return (
    <span className={`book-cover cover-${subject}`} aria-hidden="true">
      <span className="cover-grade">{grade?.toLocaleString("ar", { numberingSystem: "arab" })}</span>
      <span className="cover-title">{label}</span>
      <span className="cover-glyph"><Icon name={subject === "math" ? "math" : subject === "science" ? "science" : "book"} /></span>
    </span>
  );
}
