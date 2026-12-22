import {createElement} from "react";
import {Source, type SourceNode, type Renderer} from "./Source";
import {SourceSectionProvider, sections} from "./Sections";

export function SourcePlan({
  plan,
  remaining,
  subscribe,
}: {
  plan: string;
  remaining: number;
  subscribe: () => void;
}) {
  const billingFrame = sections.billingFrame;
  const planCard = sections.planCard as { tag: string; props: Record<string, any>; children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };

  const render: Renderer = (node, renderChildren, props) => {
    console.log('[SourcePlan render] node:', node?.tag, 'node.binding:', node?.binding);
    if (node === billingFrame) {
      return (
        <Source
          node={billingFrame}
          render={(n, _child, _p) => {
            if (n.binding === "sectionBanner") return <div className="portal-heading"><span className="page-symbol" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-credit-card" aria-hidden="true" focusable="false"><rect width="20" height="14" x="2" y="5" rx="2"></rect><line x1="2" x2="22" y1="10" y2="10"></line><path d="M6 14h2"></path></svg></span><div><h1>الاشتراك</h1><p className="muted">راجع رصيد التجربة والخطة المقترحة للمعلمين.</p></div></div>;
            if (n.binding === "pageContent") return (
              <div className="plans-grid">
                <Source node={sections.planCard} key="trial" render={(n, _child, p) => {
                  console.log('[PlanCard render trial pageContent] n:', n);
                  if (n.props?.id === "workshop-plan-pro") p["data-plan-id"] = "trial";
                  // Fill in dynamic content for trial plan
                  if (n.tag === "h3") return createElement(n.tag, p, "التجربة المجانية");
                  // Price: children[1] is div with two spans
                  if (n.tag === "span" && n.props.class?.includes("text-4xl")) return createElement(n.tag, p, "0");
                  if (n.tag === "span" && n.props.class?.includes("text-sm")) return createElement(n.tag, p, "₪ / شهر");
                  // Remaining operations: children[2] is p with text-blue-600
                  if (n.tag === "p" && n.props.class?.includes("text-blue-600")) return createElement(n.tag, p, `متبقي ${remaining} عمليات`);
                  // Benefits list: children[5] is div with border-t, children[1] is ul
                  if (n.tag === "ul") {
                    const benefitsDiv = planCard.children[5] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                    const ul = benefitsDiv.children[1] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                    return <Source node={ul.children[0]} key="benefits" render={(li, _c, lp) => {
                      if (li.tag === "li") lp["data-benefit"] = "benefit";
                      return createElement(li.tag, lp);
                    }} />;
                  }
                  // Subscribe button: children[4] is button
                  if (n.tag === "button" && n.props.class?.includes("from-blue-500")) {
                    p.disabled = true;
                    p.title = "عرض تجريبي";
                    p.onClick = subscribe;
                    return createElement(n.tag, p, "الاشتراك (عرض تجريبي)", ..._child().filter(c => typeof c !== "string"));
                  }
                  return createElement(n.tag, p, ..._child());
                }} />
                <Source node={sections.planCard} key="teacher" render={(n, _child, p) => {
                  console.log('[PlanCard render teacher pageContent] n:', n);
                  if (n.props?.id === "workshop-plan-pro") p["data-plan-id"] = "teacher";
                  if (n.tag === "h3") return createElement(n.tag, p, "خطة المعلم");
                  // Price: children[1] is div with two spans
                  if (n.tag === "span" && n.props.class?.includes("text-4xl")) return createElement(n.tag, p, "15");
                  if (n.tag === "span" && n.props.class?.includes("text-sm")) return createElement(n.tag, p, "₪ / شهر");
                  // Remaining operations
                  if (n.tag === "p" && n.props.class?.includes("text-blue-600")) return createElement(n.tag, p, "متبقي غير محدود");
                  // Benefits list
                  if (n.tag === "ul") {
                      const benefitsDiv = planCard.children[5] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                      const ul = benefitsDiv.children[1] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                      return <Source node={ul.children[0]} key="benefits" render={(li, _c, lp) => {
                        if (li.tag === "li") lp["data-benefit"] = "benefit";
                        return createElement(li.tag, lp);
                      }} />;
                  }
                  if (n.tag === "button" && n.props.class?.includes("from-blue-500")) {
                    p.onClick = subscribe;
                    return createElement(n.tag, p, "الاشتراك", ..._child().filter(c => typeof c !== "string"));
                  }
                  return createElement(n.tag, p, ..._child());
                }} />
              </div>
            );
          }}
        />
      );
    }
    if (node.binding === "sectionBanner") return <><strong>نسخة تجريبية</strong><span className="font-medium text-teachpad-muted"> — متبقي {remaining} عمليات إنشاء</span></>;
    return createElement(node.tag, props, ...renderChildren());
  };

  return (
    <SourceSectionProvider value={{plan,remaining,billing:subscribe}}>
      <div data-source-section="billing">
        <Source node={sections.billingFrame} render={render} slots={{
          sectionBanner: <><strong>نسخة تجريبية</strong><span className="font-medium text-teachpad-muted"> — متبقي {remaining} عمليات إنشاء</span></>,
          pageContent: <div className="plans-grid">
            <Source node={sections.planCard} key="trial" render={(n, _child, p) => {
              if (n.props?.id === "workshop-plan-pro") p["data-plan-id"] = "trial";
              if (n.tag === "h3") return createElement(n.tag, p, "التجربة المجانية");
              if (n.tag === "span" && n.props.class?.includes("text-4xl")) return createElement(n.tag, p, "0");
              if (n.tag === "span" && n.props.class?.includes("text-sm")) return createElement(n.tag, p, "₪ / شهر");
              if (n.tag === "p" && n.props.class?.includes("text-blue-600")) return createElement(n.tag, p, `متبقي ${remaining} عمليات`);
              if (n.tag === "ul") {
                const benefitsDiv = planCard.children[5] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                const ul = benefitsDiv.children[1] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                return <Source node={ul.children[0]} key="benefits" render={(li, _c, lp) => {
                  if (li.tag === "li") lp["data-benefit"] = "benefit";
                  return createElement(li.tag, lp);
                }} />;
              }
              if (n.tag === "button" && n.props.class?.includes("from-blue-500")) {
                p.disabled = true;
                p.title = "عرض تجريبي";
                p.onClick = subscribe;
                return createElement(n.tag, p, "الاشتراك (عرض تجريبي)", ..._child().filter(c => typeof c !== "string"));
              }
              return createElement(n.tag, p, ..._child());
            }} />
            <Source node={sections.planCard} key="teacher" render={(n, _child, p) => {
              if (n.props?.id === "workshop-plan-pro") p["data-plan-id"] = "teacher";
              if (n.tag === "h3") return createElement(n.tag, p, "خطة المعلم");
              if (n.tag === "span" && n.props.class?.includes("text-4xl")) return createElement(n.tag, p, "15");
              if (n.tag === "span" && n.props.class?.includes("text-sm")) return createElement(n.tag, p, "₪ / شهر");
              if (n.tag === "p" && n.props.class?.includes("text-blue-600")) return createElement(n.tag, p, "متبقي غير محدود");
              if (n.tag === "ul") {
                const benefitsDiv = planCard.children[5] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                const ul = benefitsDiv.children[1] as { children: { tag: string; props: Record<string, any>; children: SourceNode[] }[] };
                return <Source node={ul.children[0]} key="benefits" render={(li, _c, lp) => {
                  if (li.tag === "li") lp["data-benefit"] = "benefit";
                  return createElement(li.tag, lp);
                }} />;
              }
              if (n.tag === "button" && n.props.class?.includes("from-blue-500")) {
                p.onClick = subscribe;
                return createElement(n.tag, p, "الاشتراك", ..._child().filter(c => typeof c !== "string"));
              }
              return createElement(n.tag, p, ..._child());
            }} />
          </div>
        }}
      />
      </div>
      </SourceSectionProvider>
  );
}