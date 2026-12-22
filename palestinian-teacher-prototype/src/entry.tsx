// Keep the literal public page's original CSS cascade isolated from application CSS.
const publicPath = location.pathname.replace(/\/$/, "") || "/";
const publicPages=["school-excellence","ai-tools","lesson-plan-generator","worksheet-generator","presentation-generator","notes-generator","classroom-activity-generator","pricing","academy","contact","privacy","terms","refund"] as const;
const publicPage=publicPages.find(page=>publicPath==="/"+page);
if(publicPage){
  void Promise.all([import("react-dom/client"),import("./features/public-pages/PublicPage")])
    .then(([{createRoot},{PublicPage}])=>createRoot(document.getElementById("root")!).render(<PublicPage page={publicPage} english={import.meta.env.DEV&&new URLSearchParams(location.search).get('reference')==='english'}/>));
} else if (publicPath === "/teachpad-english") {
  void Promise.all([import("react-dom/client"), import("./features/LandingEnglish")])
    .then(([{createRoot},{LandingEnglish}])=>createRoot(document.getElementById("root")!).render(<LandingEnglish/>));
} else if (publicPath === "/" || publicPath === "/landing") {
  void Promise.all([import("react-dom/client"), import("./features/Landing")])
    .then(([{ createRoot }, { Landing }]) => createRoot(document.getElementById("root")!).render(<Landing />));
} else {
  void import("./main");
}
