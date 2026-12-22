import { useState } from "react";
import { iconGlyphs } from "../icons";
import type { Task } from "../types";
import { BookCover } from "./BookCover";
import { EmptyVisual, FloatingToolIcon, LoadingVisual, ProductShowcase } from "./ProductShowcase";
import { ToolCards } from "./Shell";
import type { Shortcut } from "./tool-identities";
import { cards } from "./tool-identities";

const coreTools: Task[] = ["worksheet", "exam", "lesson_plan"];

export function DesignShowcase() {
  const requested = new URLSearchParams(location.search).get("tool");
  const chosen = coreTools.find((task) => task === requested);
  const [chip, setChip] = useState("الرياضيات");
  return (
    <main className="design-showcase">
      <header>
        <h1>{chosen ? cards[chosen].title : "معرض التصميم"}</h1>
        {!chosen && <p className="artist-note">معاينات بصرية لمنصة المعلم.</p>}
        <nav aria-label="معاينات الأدوات">
          <a href="/dev/design-showcase">المعرض</a>
          {coreTools.map((task) => <a key={task} href={`?tool=${task}`}>{cards[task].title}</a>)}
        </nav>
      </header>
      {chosen ? (
        <figure className="solo-art" aria-label={`معاينة ${cards[chosen].title}`}>
          <ProductShowcase task={chosen} format="feature" />
        </figure>
      ) : (
        <>
          <div className="featured-art">
            {coreTools.map((task) => (
              <figure key={task}>
                <ProductShowcase task={task} format="feature" />
                <figcaption>{cards[task].title}</figcaption>
              </figure>
            ))}
          </div>
          <div className="showcase-samples">
            <section className="panel">
              <h2>أيقونات الأدوات</h2>
              <div className="sample-tiles">
                {(Object.keys(cards) as Shortcut[]).filter((tool) => tool !== "books").map((tool) => (
                  <FloatingToolIcon key={tool} icon={iconGlyphs[cards[tool].icon]} accent={cards[tool].accent} tool={tool} size="lg" />
                ))}
              </div>
              <h2>الأزرار والاختيارات</h2>
              <div className="actions">
                <button className="primary">إنشاء</button>
                <button>معاينة</button>
              </div>
              <div className="choices">
                {["الرياضيات", "العلوم"].map((subject) => (
                  <button key={subject} aria-pressed={chip === subject} className={chip === subject ? "selected" : ""} onClick={() => setChip(subject)}>{subject}</button>
                ))}
              </div>
              <h2>أغلفة الكتب</h2>
              <div className="sample-book">
                <BookCover subject="math" label="الرياضيات" grade={7} />
                <BookCover subject="science" label="العلوم" grade={8} />
              </div>
            </section>
            <section className="panel">
              <h2>بطاقات الأدوات</h2>
              <ToolCards items={coreTools} open={(task) => { location.search = `?tool=${task}`; }} />
            </section>
            <section className="panel">
              <h2>التحميل والحالات الفارغة</h2>
              <LoadingVisual task="worksheet" />
              <div className="sample-tiles">
                <EmptyVisual kind="recent" />
                <EmptyVisual kind="saved" />
                <EmptyVisual kind="search" />
              </div>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
