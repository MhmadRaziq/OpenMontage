import { toolAccentStyle } from './features/tool-identities';
import { BookOpen, ClipboardList, ListChecks, PencilLine } from 'lucide-react';
import {SourceAppearance} from "./features/extracted-app/Appearance";
import {ExtractedDashboard} from "./features/extracted-app/Dashboard";
import { readPendingGeneration, rememberPendingGeneration } from "./lib/usage-request";
import { useTeacherUsage } from "./features/useTeacherUsage";
import { TeacherPlan } from "./features/TeacherPlan";
import { usageMessages } from "./data/teacher-usage";
import {canGenerateFromReadiness,canRetryGenerationFailure,readinessPageLabel,type GenerationReadiness} from './data/generation-readiness.ts';
import {schoolAssessmentLabels,assessmentScope,resolveSchoolAssessment,schoolAssessmentConfig,isSchoolAssessment,subjectAssessmentScheme} from './assessment-style/school-assessments';
import {ContentPicker} from './features/ContentPicker';
import {DevDocumentReview} from './features/DevDocumentReview';
import { developmentSourceBadge, developmentContextAllowed } from './data/development-generation';
import {applyQuickEdit,printReadiness,recheckEditedDocument} from './lib/quick-edit';
import {qualityFingerprint} from './lib/generation-quality';
import type {QuickCommit} from './features/QuickEditPanel';
import {runGenerationQuality} from "./lib/generation-quality";
import {TeacherPreferences} from "./features/TeacherPreferences";
import {applyTeacherPreferences,controlPreference,learnTeacherPreferences,type Preference,type PreferenceAction,type PreferenceScope} from "./lib/teacher-preferences";
import {readTeacherPreferences,updateTeacherPreference} from "./data/teacher-preferences";
import {canonical as preferenceCanonical} from "./lib/document-history";
import { DocumentHistory } from "./features/DocumentHistory";
import { appendVersion, createHistory, duplicateHistory, type DocumentHistory as HistoryRecord } from "./lib/document-history";
import { fetchDocumentHistory, changeDocumentHistory } from "./data/document-history";
import { queryFor } from "./features/BooksLibrary";
import { useCurriculumSession } from "./features/auth/CurriculumSession";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Artifact, Config, Selection, State, Task, Theme } from "./types";
import { cascade, curriculum, initialSelection, lessonPageReferences, resolve } from "./data/curriculum";
import { curriculumFixtureMode } from "./data/current-curriculum";
import { readCurriculumQuery, type CurriculumCoordinates } from "./data/teacher-curriculum";
import { readGenerationReadiness, generateFromTextbook, listVisualArtifacts, saveVisualArtifact } from "./data/textbook-pilot";
import { useTeacherCurriculum } from "./data/use-teacher-curriculum";
import { TeacherCurriculum } from "./features/TeacherCurriculum";
import {
  defaultConfig,
  mixTotal,
  taskLabels,
  typeLabels,
} from "./lib/generation";
import { commitGeneration, readState, saveState } from "./lib/storage";
import { Icon, Modal, NumberStepper, Toast } from "./components";
import { AccountDetails } from "./features/auth/Account";
import { firstResourcePaths, type FirstResource, type TeacherAccount, type TeacherSetup } from "./features/auth/model";
import { Editor } from "./features/Editor";
import { GenerationError, type LiveDocumentType } from "./lib/generation-contract";
import {
  examTypeLabel,
  examTypeOptions,
  isSupportedExamDocumentType,
  type ExamDocumentType,
} from "./lib/exam-types";
import {
  documentTypeFromSearch,
  examCreateHref,
  isExamCreatePath,
  searchWithDocumentType,
} from "./lib/creation-route";
import {
  buildLiveTeacherGenerationRequest,
  buildTeacherGenerationRequest,
  monthlyExamConfigForLesson,
} from "./lib/generation-request";
import {
  MockGenerationProvider,
  RemoteGenerationProvider,
  failureMessage,
} from "./lib/providers";
import { track } from "./lib/pilot-events";
import { logViewportDiagnostics } from "./dev/viewport-diagnostics";
import {
  cards,
  defaultShortcuts,
  destinations,
  isFunctional,
  QuickAccess,
  ToolCatalog,
} from "./features/Shell";
import type { Destination, FutureTool, Shortcut } from "./features/Shell";
import {
  Assistant,
  Books,
  FutureToolPage,
} from "./features/Portal";
import "./design-system/tokens.css";
import "./style.css";
import "./dev-document-review.css";
import "./shell.css";
import "./polish.css";
import "./premium.css";
import "./workspace-system.css";
import { ToolVisual } from "./features/ProductShowcase";
import { ToolGenerationState } from "./features/ToolGenerationState";
import { arabicDigits, latinDigits, marksNoun, marksPhrase, questionCountPhrase } from "./document-engine/marks.ts";
import { demoAssessmentProfile } from "./document-engine/fixtures.ts";
import { renderFormalExamHeaderHtml } from "./document-engine/exam-header.ts";
import type { AssessmentHeader } from "./document-engine/types.ts";
import { MonthlyExamTeacherPanel } from "./features/MonthlyExamTeacherPanel.tsx";
import "./exam-builder.css";
import "./shell-polish.css";
import "./teachpad-dashboard.css";
import "./creation-tools.css";

import "./creation-wizard.css";
import "./content-picker.css";
import "./shell-rail-layout.css";


type Page = Destination | "selector" | "task" | "config" | "setup" | "editor" | "future" | "monthly_exam";
const descriptions = {
  worksheet: "تدريب منظم قابل للطباعة",
  exam: "اختبار بعلامات وتغطية محددة",
  lesson_plan: "خطة منظمة للحصة",
};
const examTypeCards: Record<ExamDocumentType, {
  readonly icon: "calendar" | "book" | "brand";
  readonly description: string;
  readonly badge?: string;
}> = {
  daily_exam:{icon:"calendar",description:"10 علامات"},
  daily_exam_2:{icon:"calendar",description:"10 علامات"},
  monthly_exam: { icon: "calendar", description: "اختبار دوري قصير لقياس تقدم الطلبة" },
  midterm_exam: { icon: "book", description: "سيكون متاحًا قريبًا", badge: "قريبًا" },
  final_exam: { icon: "brand", description: "40 علامة" },
};
const tasks: Task[] = ["worksheet", "exam", "lesson_plan"];
// A bare exam has no live document type. Keep the legacy fixture card, but
// require an explicit subtype (currently the monthly card) in live mode.
const creationTasks = tasks;
/**
 * Exam setup must name its document type. A bare exam is represented by an
 * explicit `documentType: undefined` so a missing argument can never silently
 * clear an existing monthly subtype.
 */
type SetupInput<S extends { lessonId?: string } = { lessonId?: string }> = {
  selection: S;
} & (
  | { task: "exam"; documentType: LiveDocumentType | undefined }
  | { task: Exclude<Task, "exam">; documentType?: undefined }
);
const mode = import.meta.env.VITE_GENERATION_MODE === "real" ? "real" : "mock";
const provider =
  mode === "real"
    ? new RemoteGenerationProvider()
    : new MockGenerationProvider();
// Captured source UI is the default in development and production.
const capturedWizard=true;
import {ToolFlow} from './features/extracted-app/ToolFlow';
import {ToolPageShell,toolSectionClass} from './features/extracted-app/ToolFrame';
import './features/extracted-app/exam-tool.css';
import {curriculumToolGroups} from './features/extracted-app/tool-curriculum';
import {ExtractedShell} from "./features/extracted-app/Shell";
import {SourceSectionProvider} from "./features/extracted-app/Sections";
import {SourceResources} from "./features/extracted-app/Resources";
import {SourceWorkshops} from "./features/extracted-app/Workshops";
import {SourceSettings} from "./features/extracted-app/Settings";
import {ToolSetup} from "./features/extracted-app/ToolSetup";
import {SourcePlan} from "./features/extracted-app/Plan";
import "./features/extracted-app/original-scoped.css";
import "./features/extracted-app/sections-original.css";
import "./features/extracted-app/arabic-adapter.css";

const lessonIndex = !curriculumFixtureMode ? [] : curriculum.flatMap((grade) =>
  grade.subjects.flatMap((subject) =>
    subject.semesters.flatMap((semester) =>
      semester.units.flatMap((unit) =>
        unit.lessons.map((lesson) => ({
          lesson,
          path: `${grade.label} · ${subject.label} · ${semester.label} · ${unit.label}`,
          selection: {
            gradeId: grade.id,
            subjectId: subject.id,
            semesterId: semester.id,
            unitId: unit.id,
            lessonId: lesson.id,
          },
        })),
      ),
    ),
  ),
);

const emptySelection: Selection = { gradeId: "", subjectId: "", semesterId: "", unitId: "", lessonId: "" };
const creationSelectionKey=(task:Task,scope:{gradeId?:string;subjectId?:string;semesterId?:string|number;semester?:string|number;branchId?:string;specializationId?:string})=>
  JSON.stringify([task,scope.gradeId??"",scope.branchId??"",scope.specializationId??"",scope.subjectId??"",scope.semesterId??scope.semester??""]);

function App({ account, saveProfile, logout, initialTool, initialView = "home", initialScope, initialDocumentType }: {
  account: TeacherAccount;
  saveProfile: (setup: TeacherSetup) => Promise<void>;
  logout: () => Promise<void>;
  initialTool?: Shortcut;
  initialScope: CurriculumCoordinates;
  initialView?: Destination;
  initialDocumentType?: LiveDocumentType;
}) {
  const curriculumSession = useCurriculumSession();
  const storageScope = curriculumFixtureMode && account.id === "fixture-existing"
    ? undefined : account.id;
  const initialTask: Task | null = initialDocumentType === "monthly_exam" ? "exam"
    : initialTool && initialTool !== "books" && isFunctional(initialTool) ? initialTool : null;
  const [state, setState] = useState<State>(() => readState(storageScope, curriculumFixtureMode));
  const {usage, error:usageError, refresh:refreshUsage}=useTeacherUsage(!curriculumFixtureMode);
  const remaining=curriculumFixtureMode?state.remaining:usage?.remaining??0;
  const planLabel=curriculumFixtureMode||usage?.plan==='free'?'نسخة تجريبية':'خطة المعلم';
  const [page, setPage] = useState<Page>(initialTask
    ? capturedWizard && curriculumFixtureMode && initialTask!=="exam" ? "setup" : "selector"
    : initialTool === "books" ? "books" : initialTool ? "future" : initialView);
  const [setupStep, setSetupStep] = useState<1 | 2>(1);
  const [selection, setSelection] = useState<Selection>(initialTask
    ? capturedWizard && curriculumFixtureMode && initialTask!=="exam"
      ? { ...initialSelection, unitId: "", lessonId: "" }
      : emptySelection
    : state.lastLesson);
  const [task, setTask] = useState<Task>(initialTask ?? "worksheet");
  // The create URL is the single durable source of the exam subtype. Reading it
  // on every render means submit, config UI and navigation cannot disagree.
  const [, bumpRouteVersion] = useState(0);
  const documentType = documentTypeFromSearch(location.search);
  const requestedDocumentType = documentType;
  const [config, setConfigState] = useState<Config>(() =>
    ({
      ...defaultConfig(initialTask ?? "worksheet", capturedWizard ? "" : selection.lessonId),
      ...(initialTask === "worksheet" ? { target: 13 } : {}),
      ...(initialTask === "lesson_plan" && capturedWizard ? { approach: "تفاعلي" } : {}),
    }),
  );
  const creationConfigReady=useRef(false);
  const explicitConfig=useRef(new Set<keyof Config>());
  const baseConfig=useRef(config);
  const [preferenceError,setPreferenceError]=useState("");
  function resetConfig(next:Config){explicitConfig.current.clear();baseConfig.current=structuredClone(next);setConfigState(next);}
  function setConfig(update:Config|((current:Config)=>Config)){
    setConfigState(current=>{
      const next=typeof update==='function'?update(current):update;
      for(const key of Object.keys(next) as (keyof Config)[]){
        if(preferenceCanonical(next[key])!==preferenceCanonical(current[key]))explicitConfig.current.add(key);
        if(explicitConfig.current.has(key))Object.assign(baseConfig.current,{[key]:structuredClone(next[key])});
      }
      return next;
    });
  }
  const [artifactId, setArtifactId] = useState<string | null>(null);
  const [historyId,setHistoryId] = useState<string|null>(null);
  const [historyData,setHistoryData] = useState<HistoryRecord>();
  const [historyBusy,setHistoryBusy] = useState(false);
  const [historyError,setHistoryError] = useState("");
  const historyLoadingId=useRef<string|null>(null);
  const savedOnly = page === "saved";
  const [quickOpen, setQuickOpen] = useState(false);

  const [signingOut, setSigningOut] = useState(false);
  const [requestedTask, setRequestedTask] = useState<Task | null>(initialTask);
  const [futureTool, setFutureTool] = useState<FutureTool>(initialTool && initialTool !== "books" && !isFunctional(initialTool) ? initialTool : "presentation");
  const shortcuts = Array.isArray(state.shortcuts)
    ? [
        ...new Set(
          state.shortcuts.filter((id): id is Shortcut =>
            Object.hasOwn(cards, id),
          ),
        ),
      ].slice(0, 4)
    : defaultShortcuts;
  const inLibrary = page === "resources" || page === "saved";
  const createdCount = (type: Shortcut) =>
    state.artifacts.filter((a) => a.type === type).length;
  const [resourceQuery, setResourceQuery] = useState("");
  const [resourceType, setResourceType] = useState<Shortcut | "">("");
  const [resourcePair, setResourcePair] = useState("");
  const [showSource, setShowSource] = useState(false);
  const [lessonQuery, setLessonQuery] = useState("");
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const [status, setStatus] = useState("تم الحفظ");
  const [visualSaveStatus, setVisualSaveStatus] = useState("تم الحفظ");
  const visualSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const remoteArtifactIds = useRef(new Set<string>());
  const remotelyStored = (a: Artifact) => Boolean(a.generationMeta?.visualGrounding || remoteArtifactIds.current.has(a.id));
  useEffect(() => {
    if (curriculumFixtureMode || !curriculumSession) return;
    const abort = new AbortController();
    const started = Date.now();
    void listVisualArtifacts(curriculumSession.request, abort.signal).then((saved) => {
      if (abort.signal.aborted) return;
      remoteArtifactIds.current = new Set(saved.map(a => a.id));
      setState((current) => {
        const cached = current.artifacts.filter((artifact) => !saved.some(row => row.id === artifact.id) && (!artifact.generationMeta?.visualGrounding ||
          (Date.parse(artifact.createdAt) >= started && !saved.some((row) => row.id === artifact.id))));
        return { ...current, artifacts: [...cached, ...saved].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
      });
    }).catch(() => { /* Browser drafts remain available if the local store is offline. */ });
    return () => abort.abort();
  }, [account.provider, curriculumSession]);
  const reviewLinkOpened=useRef(false);
  useEffect(()=>{
    if(!import.meta.env.DEV||account.provider!=='local'||reviewLinkOpened.current)return;
    const id=new URLSearchParams(location.search).get('review');
    if(id&&remoteArtifactIds.current.has(id)&&state.artifacts.some(a=>a.id===id)){
      reviewLinkOpened.current=true;setArtifactId(id);setPage('editor');
    }
  },[state.artifacts,account.provider]);
  const [busy, setBusy] = useState(false);
  const [generationRequested,setGenerationRequested]=useState(false);
  const [worksheetResponseReceived,setWorksheetResponseReceived]=useState(false);
  const showGenerating = busy && (page === "setup" || page === "config");
  const [toast, setToast] = useState("");
  const [sourceReadiness,setSourceReadiness]=useState<GenerationReadiness|null>(null);
  const [readinessError,setReadinessError]=useState<string|null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [officialSelection, setOfficialSelection] = useState(initialScope);
  const { repository, visualPilot, developmentGeneration, paths:teacherPaths } = useTeacherCurriculum(!curriculumFixtureMode);
  const demoScopeApplied = useRef(false);
  useEffect(() => {
    if (demoScopeApplied.current || !repository?.localDemo || repository.localDemo.ownerId !== account.id || Object.values(initialScope).some(value => value !== undefined)) return;
    const defaultPair=account.setup.teachingPairs.find(pair=>pair.split("/")[1]===repository.localDemo?.defaultSubjectId)??account.setup.teachingPairs[0];
    const path = repository.teachingPath(defaultPair);
    if (!path) return;
    const term = repository.resolve(path.coordinates).terms[0];
    if (!term) return;
    const resolved = repository.resolve({ ...path.coordinates, semester: term.number });
    const book = resolved.bookChoices[0];
    const recent = state.artifacts.find(a => a.generationMeta?.provider === "offline-demo-seed");
    const unit = recent ? book?.book.units.find(u => u.id === recent.scope.unitIds[0]) : book?.book.units[0];
    const lessonId = recent?.scope.lessonIds[0] ?? unit?.lessons[0]?.id;
    if (!book || !unit || !lessonId) return;
    setOfficialSelection({ ...path.coordinates, semester: term.number, assignmentId: book.id, unitId: unit.id, lessonId });
    demoScopeApplied.current = true;
  }, [repository, account.id, state.artifacts]);
  const rememberedPaths = [...new Map(account.setup.teachingPairs.flatMap((pair) => {
    const path = repository?.teachingPath(pair);
    return path ? [[path.key, path] as const] : [];
  })).values()];
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [paywall, setPaywall] = useState(false);
  const running = useRef(false);
  const unresolvedGeneration = useRef<{ intent: string; id: string } | null>(curriculumFixtureMode?null:readPendingGeneration(account.id));
  const homeAt = useRef(performance.now());
  const main = useRef<HTMLElement>(null);



  const theme =
    state.theme === "dark" || state.theme === "system" ? state.theme : "light";
  const dark = theme === "dark" || (theme === "system" && systemDark);
  function changeTheme(theme: Theme) {
    setState((current) => ({ ...current, theme }));
    localStorage.setItem("musanid-app-theme",theme);
  }
  async function performLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch {
      setToast("تعذر تسجيل الخروج. حاول مرة أخرى.");
      setSigningOut(false);
    }
  }
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark?"dark":"light";
    document.documentElement.classList.toggle("dark",dark);
  }, [dark]);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(preference.matches);
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);
  // dev-only: dump the resolved viewport geometry for the dashboard
  useEffect(() => {
    if (!import.meta.env.DEV || page !== "home") return;
    logViewportDiagnostics();
  }, [page]);
  const context = resolve(curriculumFixtureMode ? selection : emptySelection);
  // The teaching pairs the teacher already owns, resolved against the demo
  // catalog. Only used in fixture mode to offer a compact context switch
  // instead of a wizard.
  const fixtureContexts = !curriculumFixtureMode ? [] : curriculum.flatMap(grade => grade.subjects.flatMap(subject => {
    const owned = account.setup.teachingPairs.some(pair => { const [gradeId, subjectId] = pair.split("/"); return gradeId === grade.id && subjectId === subject.id; });
    const semester = subject.semesters[0];
    return owned && semester ? [{ gradeId: grade.id, subjectId: subject.id, semesterId: semester.id, unitId: "", lessonId: "" }] : [];
  }));
  const grounded = repository?.resolve(officialSelection);
  const schoolScope=assessmentScope({gradeId:grounded?.grade?.id,subjectId:grounded?.subject?.id,branchId:grounded?.branch?.id,branchLabel:grounded?.branch?.labelAr,branchKey:grounded?.branch?.key,specializationId:grounded?.specialization?.id});
  const schoolScheme=subjectAssessmentScheme(schoolScope);
  const schoolPolicy=isSchoolAssessment(documentType)?resolveSchoolAssessment(documentType,schoolScope):undefined;
  // Highlighted recommendation only — never pre-committed for the teacher.
  const recommendedExamType=schoolScheme.assessments.find(assessment=>assessment.type==='monthly_exam')?.type??schoolScheme.assessments[0]?.type;
  const developmentAllowed = import.meta.env.DEV && developmentContextAllowed(developmentGeneration,officialSelection,account.id);
  const sourceAllowsGeneration=canGenerateFromReadiness(sourceReadiness);
  // The preflight request serializes exactly like the generate request so the
  // server sees one contract: Lesson Plan carries no assessment fields
  // (rows/target), and an unsupported combination never reaches the network.
  const readinessIntent=(()=>{
    try{
      return JSON.stringify((developmentAllowed?buildTeacherGenerationRequest:buildLiveTeacherGenerationRequest)({
        task,documentType,selection:officialSelection,
        config:{...defaultConfig(task,officialSelection.lessonId??''),lessonIds:config.lessonIds}}));
    }catch{return '';}
  })();
  useEffect(()=>{
    setSourceReadiness(null);setReadinessError(null);
    if(!readinessIntent||curriculumFixtureMode||page!=='config'||!curriculumSession||!officialSelection.lessonId||!config.lessonIds.length)return;
    // Never preflight a Lesson Plan whose selected lesson is not part of the
    // current selection; the server rightly rejects that as invalid_request.
    if(task==='lesson_plan'&&!config.lessonIds.includes(officialSelection.lessonId))return;
    const controller=new AbortController();
    void readGenerationReadiness(JSON.parse(readinessIntent),curriculumSession.request,controller.signal).then(result=>{
      if(!controller.signal.aborted)setSourceReadiness(result);
    },error=>{if(!controller.signal.aborted)setReadinessError(error instanceof GenerationError?error.code:'backend_unavailable');});
    return ()=>controller.abort();
  },[readinessIntent,page,curriculumSession,curriculumFixtureMode]);

  // Creation V2 uses the same catalog resolver; known teacher context is not asked again.
  useEffect(()=>{
    if(curriculumFixtureMode||page!=="selector"||!requestedTask||!repository||!teacherPaths?.length)return;
    const preferred=teacherPaths.find(p=>p.coordinates.subjectId===(officialSelection.subjectId??repository.localDemo?.defaultSubjectId))??teacherPaths.find(p=>account.setup.teachingPairs.some(pair=>repository.teachingPath(pair)?.coordinates.subjectId===p.coordinates.subjectId))??teacherPaths[0];
    let scope:CurriculumCoordinates=officialSelection.gradeId?officialSelection:preferred.coordinates;
    if(requestedTask==="worksheet"&&!officialSelection.gradeId){
      const paths=teacherPaths.map(path=>path.coordinates);
      const tracks=new Set(paths.map(path=>JSON.stringify([path.gradeId,path.branchId,path.specializationId])));
      const subjects=new Set(paths.map(path=>path.subjectId));
      if(tracks.size>1)scope={};
      else if(subjects.size>1){
        const {gradeId,branchId,specializationId}=preferred.coordinates;
        scope={gradeId,branchId,specializationId};
      }
    }
    const term=repository.resolve(scope).terms[0];
    changeCreationContent({...scope,semester:scope.semester??term?.number},requestedTask,{seedContent:false});
    setSetupStep(1);
    setPage("config");
  },[page,repository,teacherPaths,requestedTask]);
  /**
   * Content-first entry into a creation tool. `seedContent` is false on the
   * automatic hand-off from the dashboard: the teacher lands directly on the
   * content selection with nothing preselected, so no lesson from an unrelated
   * unit is silently carried into the document.
   */
  function changeCreationContent(next:CurriculumCoordinates,nextTask:Task=task,options:{seedContent?:boolean}={}){
    if(!repository)return;
    const resolved=repository.resolve(next);
    const sameContext=next.subjectId===officialSelection.subjectId&&next.gradeId===officialSelection.gradeId&&next.branchId===officialSelection.branchId&&next.specializationId===officialSelection.specializationId&&next.semester===officialSelection.semester;
    const remembered=state.creationSelections?.[creationSelectionKey(nextTask,next)];
    const ids=options.seedContent===false?(remembered??[]):nextTask!==task?(remembered??(sameContext?config.lessonIds:[])):(next.lessonIds??(next.lessonId?[next.lessonId]:[]));
    const first=resolved.selected?.book.units.flatMap(unit=>unit.lessons.map(lesson=>({...lesson,unitId:unit.id}))).find(lesson=>lesson.id===ids[0]);
    // A fresh hand-off must not inherit a lesson from the remembered context,
    // unless this teacher previously selected content for the same tool/context.
    const normalized={...next,assignmentId:resolved.selected?.id,
      ...(ids.length?{unitId:first?.unitId??next.unitId,lessonId:ids[0],lessonIds:ids}:{unitId:undefined,lessonId:undefined,lessonIds:undefined})};
    const changed=nextTask!==task||!sameContext;
    setOfficialSelection(normalized);setTask(nextTask);setRequestedTask(nextTask);setFailure(null);
    if(changed||!creationConfigReady.current){
      creationConfigReady.current=true;
      const policyScope=assessmentScope({gradeId:resolved.grade?.id,subjectId:resolved.subject?.id,branchId:resolved.branch?.id,branchKey:resolved.branch?.key,branchLabel:resolved.branch?.labelAr,specializationId:resolved.specialization?.id});
      // The exam sub-type stays the teacher's explicit choice: a bare exam
      // entry keeps the neutral 20-mark default but commits no document type.
      const examType=isSchoolAssessment(documentType)?documentType:undefined;
      const base={...defaultConfig(nextTask,ids[0]??""),lessonIds:ids};
      resetConfig(nextTask==="exam"&&examType?schoolAssessmentConfig(examType,policyScope,base):{...base,...(nextTask==="worksheet"?{target:13}:{})});
      syncRouteDocumentType(nextTask==="exam"?examType:undefined);bumpRouteVersion(v=>v+1);
    }else setConfig(c=>({...c,lessonIds:ids}));
    setState(current=>({...current,creationSelections:{...current.creationSelections,[creationSelectionKey(nextTask,next)]:ids}}));
    explicitConfig.current.add("lessonIds");
    if(nextTask==="exam"){explicitConfig.current.add("target");explicitConfig.current.add("rows");}
  }

  const preferenceScope:PreferenceScope={teacherId:account.id,documentType:task==='exam'?(documentType??'exam'):task,
    gradeId:curriculumFixtureMode?selection.gradeId:grounded?.snapshot?.grade.id??officialSelection.gradeId??null,
    subjectId:curriculumFixtureMode?selection.subjectId:grounded?.snapshot?.subject.id??officialSelection.subjectId??null,
    semesterId:curriculumFixtureMode?selection.semesterId:String(grounded?.snapshot?.semester.number??officialSelection.semester??'')};
  const memoryRevision=preferenceCanonical(state.teacherPreferences??[]);
  const preferenceScopeRevision=preferenceCanonical(preferenceScope);
  useEffect(()=>{
    let current=true;
    if(curriculumFixtureMode){
      const examples=Object.values(state.documentHistories??{}).map(history=>({history,current:state.artifacts.find(a=>a.id===history.documentId)}));
      const memory=learnTeacherPreferences(account.id,examples,state.teacherPreferences??[],true);
      if(preferenceCanonical(memory)!==memoryRevision)setState(s=>({...s,teacherPreferences:memory}));
      return;
    }
    if(!curriculumSession)return;
    void readTeacherPreferences(curriculumSession.request).then(memory=>{if(current){setState(s=>({...s,teacherPreferences:memory}));setPreferenceError("");}},()=>{if(current)setPreferenceError('تعذر تحميل التفضيلات. حاول مرة أخرى.');});
    return()=>{current=false;};
  },[account.id,curriculumSession,state.documentHistories,page]);
  useEffect(()=>{
    if(page==='config')setConfigState(applyTeacherPreferences(baseConfig.current,state.teacherPreferences??[],preferenceScope,explicitConfig.current));
  },[memoryRevision,preferenceScopeRevision,page]);
  async function preferenceControl(id:string,action:PreferenceAction){
    try{
      const memory=curriculumFixtureMode?controlPreference(state.teacherPreferences??[],account.id,id,action)
        :await updateTeacherPreference(id,action,curriculumSession!.request);
      const next={...state,teacherPreferences:memory};
      if(curriculumFixtureMode)saveState(next,storageScope);
      setState(s=>({...s,teacherPreferences:memory}));setPreferenceError("");
    }catch{setPreferenceError('تعذر تحديث التفضيل. حاول مرة أخرى.');}
  }
  const monthlyPilotSelection = curriculumFixtureMode
    ? selection
    : { gradeId: officialSelection.gradeId, subjectId: officialSelection.subjectId, lessonId: officialSelection.lessonId };
  const monthlyPilotAvailable = monthlyPilotSelection.gradeId === "grade-08" &&
    monthlyPilotSelection.subjectId === "science" && monthlyPilotSelection.lessonId === "lesson-01-01";
  const monthlyUnitLabel = curriculumFixtureMode ? context.unit?.label : grounded?.unit?.title;
  const examUnits = curriculumFixtureMode
    ? (() => {
      const units = context.semester?.units ?? [];
      const bookEditionId = context.unit?.bookEditionId ?? units[0]?.bookEditionId;
      return units.filter((unit) => !bookEditionId || unit.bookEditionId === bookEditionId)
        .map((unit) => ({ ...unit, completeSourceCoverage: true }));
    })()
    : grounded?.selected?.book.units.filter((unit) => unit.lessons.some((lesson) => developmentAllowed || lesson.hasSource)).map((unit) => ({
      id: unit.id, label: unit.title, pageEnd:unit.pageEnd, completeSourceCoverage: unit.completeSourceCoverage, lessons: unit.lessons.filter((lesson) => developmentAllowed || lesson.hasSource).map((lesson) => ({ id: lesson.id, label: lesson.title,pageStart:lesson.pageStart,pageEnd:lesson.pageEnd })),
    })) ?? [];
  const last = resolve(curriculumFixtureMode ? state.lastLesson : emptySelection);
  const hasPickedLesson = state.hasPickedLesson !== false;
  const artifact = state.artifacts.find((a) => a.id === artifactId);
  const resumeArtifact = state.artifacts.find(a => a.id === state.lastOpenedArtifactId) ?? state.artifacts[0];
  const resourceScope = state.artifacts.filter((a) => !savedOnly || a.saved);
  const query = resourceQuery.trim().toLocaleLowerCase("ar");
  const filteredResources = resourceScope.filter((a) => {
    const labels = [
      a.title,
      a.scope.gradeLabel,
      a.scope.subjectLabel,
      ...a.scope.lessonLabels,
    ];
    return (
      (!resourceType || a.type === resourceType) &&
      (!resourcePair ||
        `${a.scope.gradeId}/${a.scope.subjectId}` === resourcePair) &&
      (!query || labels.join(" ").toLocaleLowerCase("ar").includes(query))
    );
  });
  const sourceBook = context.semester?.books.find((book) => book.id === context.unit?.bookEditionId);
  const pageReferences = context.lesson && showSource ? lessonPageReferences(context.lesson.id) : [];
  const total = mixTotal(config);
  const questionCount = config.rows.reduce(
    (n, row) => n + (row.enabled ? row.count : 0),
    0,
  );
  // The preview calls the same header renderer as the printed exam document.
  const examHeaderPreview: AssessmentHeader = {
    kind: "exam",
    examTypeLabel: examTypeLabel(documentType) ?? "اختبار شهري",
    subject: (curriculumFixtureMode?context.subject?.label:grounded?.subject?.label)??"",
    grade: (curriculumFixtureMode?context.grade?.label:grounded?.grade?.labelAr)??"",
    semester: (curriculumFixtureMode?context.semester?.label:grounded?.semester?.label)??"",
    academicYear: demoAssessmentProfile.academicYear,
    section: demoAssessmentProfile.defaultClassSection,
    unit: monthlyUnitLabel,
    lesson: curriculumFixtureMode ? context.lesson?.label : grounded?.lesson?.title,
    duration: `${arabicDigits(config.duration)} دقيقة`,
  };
  const examHeaderPreviewHtml = task === "exam"
    ? renderFormalExamHeaderHtml({
      header: examHeaderPreview,
      profile: {
        ...demoAssessmentProfile,
        schoolName: account.setup.school || demoAssessmentProfile.schoolName,
      },
      total: config.target,
      template: "monthly_exam",
    })
    : "";
  useEffect(() => {
    setStatus("جارٍ الحفظ...");
    let timer: ReturnType<typeof setTimeout>;
    try {
      saveState(state, storageScope);
      timer = setTimeout(() => setStatus("تم الحفظ"), 150);
    } catch {
      setStatus("تعذر الحفظ؛ تحقق من مساحة الجهاز");
    }
    return () => clearTimeout(timer);
  }, [state, storageScope]);
  useEffect(() => {
    if (page === "home") homeAt.current = performance.now();
    track("screen_view", { page });
    window.scrollTo(0, 0);
    main.current?.focus();
  }, [page]);
  useEffect(() => {
    // History navigation changes the canonical URL; force a render so the
    // derived documentType is re-read from that URL.
    function syncDocumentTypeFromLocation() {
      bumpRouteVersion((version) => version + 1);
    }
    window.addEventListener("popstate", syncDocumentTypeFromLocation);
    return () => window.removeEventListener("popstate", syncDocumentTypeFromLocation);
  }, []);
  useEffect(() => {
    if (paywall) track("paywall_seen", { remaining: state.remaining });
  }, [paywall, state.remaining]);
  function go(next: Destination) {
    if (running.current) return;

    if (next === "resources" || next === "saved") {
      setResourceQuery("");
      setResourceType("");
      setResourcePair("");
    }
    if (page === "books" && next !== "books" && /^(?:\/app)?\/books(?:\/|$)/.test(location.pathname))
      history.replaceState(null, "", "/app");
    if (next === "books" && page !== "books" && !curriculumFixtureMode)
      history.replaceState(null, "", "/app/books");
    setPage(next);
  }
  function syncRouteDocumentType(nextDocumentType?: LiveDocumentType) {
    if (!isExamCreatePath(location.pathname) && !/^\/(?:app\/)?create\//u.test(location.pathname)) return;
    history.replaceState(null, "", location.pathname + searchWithDocumentType(location.search, nextDocumentType));
  }
  function setup({ task: nextTask, selection: chosen, documentType: nextDocumentType }: SetupInput) {
    if (!chosen.lessonId) return;
    const resolvedDocumentType = nextTask === "exam" ? (nextDocumentType&&isSupportedExamDocumentType(nextDocumentType)&&isSchoolAssessment(nextDocumentType)&&resolveSchoolAssessment(nextDocumentType,schoolScope)?nextDocumentType:undefined) : undefined;
    if (nextDocumentType !== undefined && !isSupportedExamDocumentType(nextDocumentType)) {
      setFailure("unsupported_document_type");
      return;
    }
    setTask(nextTask);
    syncRouteDocumentType(resolvedDocumentType);
    track("task_selected", {
      task: nextTask,
      ...(resolvedDocumentType ? { documentType: resolvedDocumentType } : {}),
      lessonId: chosen.lessonId,
    });
    const base=resolvedDocumentType === "monthly_exam"?monthlyExamConfigForLesson(chosen.lessonId):{...defaultConfig(nextTask,chosen.lessonId),...(nextTask==='worksheet'?{target:13}:{})};
    const chosenIds=('lessonIds' in chosen&&Array.isArray(chosen.lessonIds)?chosen.lessonIds:[chosen.lessonId]) as string[];
    resetConfig({...((resolvedDocumentType&&isSchoolAssessment(resolvedDocumentType))?schoolAssessmentConfig(resolvedDocumentType,schoolScope,base):base),lessonIds:chosenIds});
    explicitConfig.current.add('lessonIds');
    if(nextTask==='exam'){explicitConfig.current.add('target');explicitConfig.current.add('rows');}
    setFailure(null);
    setSetupStep(1);
    setPage(curriculumFixtureMode&&nextTask!=="exam"?"setup":"config");
  }
  /** Dynamic callers go through here so an exam subtype is never omitted. */
  function setupIntent<S extends { lessonId?: string }>(
    task: Task,
    selection: S,
    documentType?: LiveDocumentType,
  ) {
    if (task === "exam") setup({ task, documentType, selection });
    else setup({ task, selection });
  }
  /** The selector writes the durable route; submit re-reads that same value. */
  function selectExamType(nextDocumentType: ExamDocumentType) {
    if (task !== "exam" || !isSupportedExamDocumentType(nextDocumentType)) return;
    if(!isSchoolAssessment(nextDocumentType)||!resolveSchoolAssessment(nextDocumentType,schoolScope))return;
    setConfig(c=>schoolAssessmentConfig(nextDocumentType,schoolScope,c));
    syncRouteDocumentType(nextDocumentType);
    bumpRouteVersion((version) => version + 1);
    setFailure(null);
  }
  function openTool(id: Shortcut) {
    if (id === "books") {
      go("books");
      return;
    }
    if (!isFunctional(id)) {
      history.replaceState(null,"",`/app/create/${id}`);
      setFutureTool(id);
      setPage("future");
      return;
    }
    setRequestedTask(id);
    if (id === "exam") history.replaceState(null, "", examCreateHref(location.search));
    else if (id === "worksheet" || id === "lesson_plan") history.replaceState(null, "", `/app/create/${id.replace("_","-")}`);
    if (!curriculumFixtureMode) {
      setPage("selector");
      return;
    }
    // Fixture/prototype mode: the teacher context is already known, so land
    // directly on content selection instead of repeating a grade wizard.
    const known = selection.gradeId && selection.subjectId && selection.semesterId
      ? { gradeId: selection.gradeId, subjectId: selection.subjectId, semesterId: selection.semesterId }
      : fixtureContexts[0] ?? { gradeId: initialSelection.gradeId, subjectId: initialSelection.subjectId, semesterId: initialSelection.semesterId };
    const remembered=state.creationSelections?.[creationSelectionKey(id,known)]??[];
    setSelection({ ...known, unitId: "", lessonId: remembered[0]??"" });
    setTask(id);
    setLessonQuery("");
    resetConfig({ ...defaultConfig(id, remembered[0]??""), lessonIds: remembered, ...(id === "worksheet" ? { target: 13 } : {}), ...(id === "lesson_plan" ? { approach: "تفاعلي" } : {}) });
    setSetupStep(1);
    setPage(capturedWizard&&id!=="exam" ? "setup" : "config");
  }
  function selectLesson() {
    if (!context.lesson) return;
    track("lesson_selected", { lessonId: selection.lessonId });
    setState((s) => ({ ...s, lastLesson: selection, hasPickedLesson: true }));
    if (requestedTask) setupIntent(requestedTask, selection, requestedDocumentType);
    else setPage("task");
  }
  // ---- Captured setup wizard -------------------------------------------------
  const setupSubject = resolve(selection).subject;
  const setupSemester =
    setupSubject?.semesters.find((semester) => semester.id === selection.semesterId) ??
    setupSubject?.semesters[0];
  const setupUnits = setupSemester?.units ?? [];
  const setupLessons =
    setupUnits.find((unit) => unit.id === selection.unitId)?.lessons ?? [];
  const setupBook = setupSemester?.books[0];
  function setupPick(field: keyof Selection, value: string) {
    if(field==='gradeId'||field==='subjectId'||field==='semesterId')setConfig(c=>({...c,lessonIds:[]}));
    setSelection((current) => {
      let next = cascade(current, field, value);
      if (field === "subjectId") {
        const subject = resolve({ ...current, subjectId: value }).subject;
        const semester =
          subject?.semesters.find((entry) => entry.id === next.semesterId) ??
          subject?.semesters[0];
        next = { ...next, semesterId: semester?.id ?? "" };
      }
      if (field === "unitId") {
        const unit = resolve(next).unit;
        next = { ...next, lessonId: unit?.lessons[0]?.id ?? "" };
      }
      return next;
    });
  }
  function setupPickLesson(lessonId: string) {
    setSelection((current) => {
      const subject = resolve(current).subject;
      const unit = subject?.semesters
        .flatMap((semester) => semester.units)
        .find((entry) => entry.lessons.some((lesson) => lesson.id === lessonId));
      return { ...current, unitId: unit?.id ?? current.unitId, lessonId };
    });
  }
  function setupNext() {
    if (!config.lessonIds.length) return;
    setSetupStep(2);
  }
  function setupGenerate() {
    if (!selection.lessonId || running.current) return;
    const next: Config = {
      ...baseConfig.current,
      lessonIds: config.lessonIds,
      duration: config.duration,
      approach: config.approach,
      difficulty: config.difficulty,
      rows: structuredClone(config.rows),
      language: config.language,
      components: config.components,
      objectives: config.objectives,
    };
    for (const key of [
      "lessonIds",
      "duration",
      "approach",
      "difficulty",
      "rows",
      "language",
      "components",
      "objectives",
    ] as (keyof Config)[]) {
      explicitConfig.current.add(key);
    }
    baseConfig.current = structuredClone(next);
    setConfigState(next);
    void generate();
  }
  async function loadHistory(id: string) {
    const current=state.artifacts.find(a=>a.id===id);
    if(!current) return;
    historyLoadingId.current=id;
    setHistoryError("");setHistoryData(undefined);
    try {
      const record=remotelyStored(current) && curriculumSession
        ? await fetchDocumentHistory(id,curriculumSession.request)
        : state.documentHistories?.[id]??createHistory(current,'LEGACY');
      if(historyLoadingId.current!==id) return;
      setHistoryData(record);
      setState(s=>({...s,documentHistories:{...s.documentHistories,[id]:record}}));
    }catch {if(historyLoadingId.current===id)setHistoryError('تعذر تحميل سجل المستند. حاول مرة أخرى.');}
  }
  function openHistory(id: string) {setHistoryId(id);void loadHistory(id);}
  async function historyAction(action:'save'|'finalize'|'restore'|'duplicate', id:string, version?:number) {
    if(historyBusy) return;
    const current=state.artifacts.find(a=>a.id===id);
    if(!current) return;
    setHistoryBusy(true);setHistoryError("");
    try {
      let result:{artifact:Artifact;history:HistoryRecord};
      const remote=Boolean(remotelyStored(current)&&curriculumSession);
      if(remote) {
        await visualSaveQueue.current;
        const record=historyData?.documentId===id?historyData:await fetchDocumentHistory(id,curriculumSession!.request);
        result=await changeDocumentHistory(id,{action,expectedVersion:record.versions.at(-1)!.number,artifact:current,version},curriculumSession!.request);
        remoteArtifactIds.current.add(result.artifact.id);
      } else {
        const record=state.documentHistories?.[id]??createHistory(current,'LEGACY');
        if(action==='duplicate') result=duplicateHistory(record,current);
        else {
          const restored=action==='restore'?record.versions.find(v=>v.number===version):undefined;
          if(action==='restore'&&!restored) throw Error('version_missing');
          let next={...(restored?.snapshot??current),id,saved:current.saved,updatedAt:new Date().toISOString()};
          next=recheckEditedDocument(next);
          result={artifact:next,history:appendVersion(record,next,action==='restore'?'RESTORED':action==='finalize'?'FINAL':'EDITED',restored?.number)};
        }
      }
      const apply=(s:State):State=>({...s,artifacts:action==='duplicate'?[result.artifact,...s.artifacts]:s.artifacts.map(a=>a.id===id?result.artifact:a),
        documentHistories:{...s.documentHistories,[result.artifact.id]:result.history}});
      // Explicit browser saves must be durable before announcing success.
      if(!remote) saveState(apply(state),storageScope);
      setState(apply);
      setHistoryData(result.history);
      if(action==='duplicate') {setHistoryId(result.artifact.id);historyLoadingId.current=result.artifact.id;}
      setToast(action==='restore'?'تمت استعادة النسخة':action==='duplicate'?'تم تكرار المستند':'تم حفظ نسخة المستند');
    }catch(error){
      const message=error instanceof Error&&error.message==='history_conflict'?'تم تحديث السجل في نافذة أخرى. أعد فتح السجل.':'تعذر حفظ سجل المستند. حاول مرة أخرى.';
      setHistoryError(message);setToast(message);
    }finally {setHistoryBusy(false);}
  }
  async function commitQuickEdit(id:string,{quick,printApproval,approveDocument}:Parameters<QuickCommit>[0]):Promise<boolean>{
    if(historyBusy)return false;
    const current=state.artifacts.find(a=>a.id===id);if(!current)return false;
    setHistoryBusy(true);setHistoryError("");
    try{
      const remote=Boolean(remotelyStored(current)&&curriculumSession);
      let result:{artifact:Artifact;history:HistoryRecord};
      if(remote){
        await visualSaveQueue.current;
        const record=await fetchDocumentHistory(id,curriculumSession!.request);
        const expectedVersion=record.versions.at(-1)!.number;
        result=await changeDocumentHistory(id,{
          action:printApproval?'finalize':'save',expectedVersion,quick,printApproval,
          ...(approveDocument?{approval:{version:expectedVersion,fingerprint:printApproval.baseFingerprint}}:{}),
        },curriculumSession!.request);
      }else{
        const record=state.documentHistories?.[id]??createHistory(current,'LEGACY');
        const next=quick?applyQuickEdit(current,quick):printReadiness(current,printApproval);
        result={artifact:next,history:appendVersion(record,next,printApproval?'FINAL':'EDITED')};
      }
      const apply=(s:State):State=>({...s,artifacts:s.artifacts.map(a=>a.id===id?result.artifact:a),documentHistories:{...s.documentHistories,[id]:result.history}});
      if(!remote)saveState(apply(state),storageScope);
      setState(apply);setHistoryData(result.history);setToast(printApproval?'اعتمدت نسخة نهائية للطباعة':'حفظ التعديل السريع في السجل');return true;
    }catch(error){
      const reason=error instanceof Error?error.message:'';
      const message=reason==='quick_edit_conflict'||reason==='history_conflict'?'تغير المستند في نافذة أخرى. أعد فتحه قبل التعديل.':
        reason.includes('layout')?'راجع تجاوز المحتوى وحدود صفحة الطباعة.':
        reason.includes('review')?'أكد مراجعة النص والإجابة والمصدر والملاحظات أولا.':
        reason.includes('shorter')?'أدخل نصا أقصر من النص الحالي.':
        reason.includes('text_change')?'غير صياغة العنصر المحدد قبل حفظ التعديل.':
        reason.includes('source')||reason.includes('grounding')||reason.includes('evidence')?'راجع مصادر العنصر. يلزم مصدر معتمد قبل الطباعة.':
        reason.includes('nested')?'اختر الفقرة الداخلية لتعديلها مع الحفاظ على بنية السؤال.':
        'لم يحفظ التعديل. راجع العلامات والإجابة والخيارات وفحوص الجودة.';
      setHistoryError(message);setToast(message);return false;
    }finally{setHistoryBusy(false);}
  }
  function createAgain(artifact: Artifact) {
    setSelection({
      gradeId: artifact.scope.gradeId,
      subjectId: artifact.scope.subjectId,
      semesterId: artifact.scope.semesterId,
      unitId: artifact.scope.unitIds[0],
      lessonId: artifact.scope.lessonIds[0],
    });
    const snapshot = artifact.curriculumSnapshot;
    if (snapshot && "fileSha256" in snapshot) {
      setOfficialSelection({ gradeId: snapshot.grade.id, subjectId: snapshot.subject.id,
        semester: snapshot.semester.number, branchId: snapshot.branch?.id,
        specializationId: snapshot.specialization?.id, assignmentId: snapshot.assignmentId,
        unitId: snapshot.unitId, lessonId: snapshot.lessonId });
    }
    setTask(artifact.type);
    const artifactDocumentType = artifact.generationMeta?.schoolAssessment?.documentType ??
      (artifact.generationMeta?.assessmentEngine?.documentType === "monthly_exam"?"monthly_exam":undefined);
    const nextType = artifact.type === "exam" ? artifactDocumentType : undefined;
    const nextPath = artifact.type === "exam" ? "/app/create/exam" : location.pathname;
    history.replaceState(null, "", nextPath + searchWithDocumentType(location.search, nextType));
    explicitConfig.current=new Set(Object.keys(config) as (keyof Config)[]);
    setConfig({
      ...defaultConfig(artifact.type, artifact.scope.lessonIds[0]),
      ...artifact.creationConfig,
      lessonIds: artifact.scope.lessonIds,
      target: artifact.target,
      duration: artifact.duration,
      difficulty: artifact.difficulty,
      approach: artifact.approach,
    });
    setFailure(null);
    setPage("config");
  }
  function openArtifact(id: string) {
    setState(current => ({ ...current, lastOpenedArtifactId: id }));
    track("artifact_reopened", { artifactId: id });
    void loadHistory(id);
    setArtifactId(id);
    setPage("editor");
  }
  function updateArtifact(updated: Artifact) {
    const meta = updated.generationMeta;
    if ((updated.type === 'worksheet' || updated.type === 'lesson_plan') && meta?.artifactState === 'FINAL' &&
        meta.finalApproval?.fingerprint !== qualityFingerprint(updated)) {
      const { finalApproval: _approval, ...draftMeta } = meta;
      updated = { ...updated, printReadiness: undefined, generationMeta: {
        ...draftMeta, artifactState: 'DRAFT', reviewStatus: 'HUMAN_REVIEW_REQUIRED',
      }};
    }
    setState((current) => ({
      ...current,
      artifacts: current.artifacts.map((currentArtifact) => currentArtifact.id === updated.id ? updated : currentArtifact),
    }));
    if (!remotelyStored(updated) || !curriculumSession) return;
    setVisualSaveStatus("جارٍ الحفظ...");
    const pending = visualSaveQueue.current.catch(() => {}).then(() => saveVisualArtifact(updated, curriculumSession.request));
    visualSaveQueue.current = pending;
    void pending.then(() => {
      if (visualSaveQueue.current === pending) setVisualSaveStatus("تم الحفظ");
    }, () => {
      if (visualSaveQueue.current === pending) setVisualSaveStatus("تعذر حفظ المورد محليا");
      setToast("تعذر حفظ المورد محليا. حاول مرة أخرى.");
    });
  }
  function toggleSaved(id: string) {
    const current = state.artifacts.find((artifact) => artifact.id === id);
    if (!current) return;
    const saved = !current.saved;
    setToast(saved ? "تمت إضافة المورد إلى المحفوظات" : "تمت إزالة المورد من المحفوظات");
    track("artifact_saved", { artifactId: id, saved });
    updateArtifact({ ...current, saved, updatedAt: new Date().toISOString() });
  }
  async function generate() {
    if (running.current || (!curriculumFixtureMode && !sourceAllowsGeneration)) return;
    if (curriculumFixtureMode ? remaining === 0 : !usage?.canGenerate && !unresolvedGeneration.current) {
      setPaywall(true);
      return;
    }
    running.current = true;
    if(task!=="exam")setGenerationRequested(false);
    if(task==="worksheet")setWorksheetResponseReceived(false);
    setBusy(true);
    let generationConfig:Config;
    try{
      const memory:Preference[]=curriculumFixtureMode?state.teacherPreferences??[]:await readTeacherPreferences(curriculumSession!.request);
      generationConfig=applyTeacherPreferences(baseConfig.current,memory,preferenceScope,explicitConfig.current);
    }catch{
      running.current=false;setBusy(false);setFailure('backend_unavailable');return;
    }
    if(!curriculumFixtureMode){
      try{
        const readiness=await readGenerationReadiness((developmentAllowed?buildTeacherGenerationRequest:buildLiveTeacherGenerationRequest)({task,documentType,selection:officialSelection,config:generationConfig}),curriculumSession!.request);
        setSourceReadiness(readiness);setReadinessError(null);
        if(!canGenerateFromReadiness(readiness)){running.current=false;setBusy(false);setFailure('cached_grounding_pack_missing');return;}
      }catch(error){running.current=false;setBusy(false);setFailure(error instanceof GenerationError?error.code:'backend_unavailable');return;}
    }
    const requestIntent = JSON.stringify({ task, documentType, selection: officialSelection, config:generationConfig });
    if (!unresolvedGeneration.current || unresolvedGeneration.current.intent !== requestIntent)
      unresolvedGeneration.current = { intent: requestIntent, id: crypto.randomUUID() };
    if(!curriculumFixtureMode)rememberPendingGeneration(account.id,unresolvedGeneration.current);
    const generationRequestId = unresolvedGeneration.current.id;
    setBusy(true);
    setFailure(null);
    // Dev-only, secret-free trace emitted before buildLiveTeacherGenerationRequest
    // applies the client guard. It makes the exact state reaching submit visible.
    if (import.meta.env.DEV) {
      console.debug("[monthly-exam] pre-submit state", JSON.stringify({
        task,
        documentType,
        route: location.pathname + location.search,
      }));
    }
    track("generation_started", {
      task,
      ...(documentType ? { documentType } : {}),
      mode,
      fromHomeMs: Math.round(performance.now() - homeAt.current),
    });
    const started = performance.now();
    try {
      if (simulateFailure) {
        setSimulateFailure(false);
        await new Promise((resolve) => setTimeout(resolve, 850));
        throw new GenerationError("simulated_failure");
      }
      if(task!=="exam")setGenerationRequested(true);
      const rawGenerated = curriculumFixtureMode
        ? await provider.generate(buildTeacherGenerationRequest({ task, documentType, selection, config:generationConfig }), account.setup.school)
        : await generateFromTextbook((developmentAllowed ? buildTeacherGenerationRequest : buildLiveTeacherGenerationRequest)({ task, documentType, selection: officialSelection, config:generationConfig }),
          account.setup.school, curriculumSession!.request, generationRequestId);
      if(task==="worksheet")setWorksheetResponseReceived(true);
      const generated=rawGenerated.generationMeta?.quality?rawGenerated:await runGenerationQuality(rawGenerated,
        {config:generationConfig,lessonIds:generationConfig.lessonIds,documentType,
         preferences:state.teacherPreferences,preferenceScope,explicitFields:explicitConfig.current});
      unresolvedGeneration.current = null;
      if(!curriculumFixtureMode)rememberPendingGeneration(account.id,null);
      setVisualSaveStatus("تم الحفظ");
      setState((s) => curriculumFixtureMode ? commitGeneration(s, generated) : s.artifacts.some(a=>a.id===generated.id)?s:{
        ...s,artifacts:[generated,...s.artifacts],documentHistories:{...s.documentHistories,[generated.id]:createHistory(generated)},
      });
      track("generation_succeeded", {
        task,
        ...(documentType ? { documentType } : {}),
        mode,
        artifactId: generated.id,
        elapsedMs: Math.round(performance.now() - started),
      });
      setArtifactId(generated.id);
      setPage("editor");
    } catch (error) {
      const code =
        error instanceof GenerationError ? error.code : "model_error";
      if (usageMessages[code]) {setToast(usageMessages[code]);setPaywall(true);}
      if (code !== "network_error" && code !== "backend_busy" && code !== "REQUEST_ALREADY_IN_PROGRESS") {
        unresolvedGeneration.current = null;
        if(!curriculumFixtureMode)rememberPendingGeneration(account.id,null);
      }
      track("generation_failed", {
        task,
        ...(documentType ? { documentType } : {}),
        mode,
        code,
        elapsedMs: Math.round(performance.now() - started),
      });
      setFailure(code);
    } finally {
      if (!curriculumFixtureMode) await refreshUsage();
      running.current = false;
      setBusy(false);
    }
  }
  const breadcrumb = (
    <div className="breadcrumb">
      {(curriculumFixtureMode ? [
        context.grade?.label,
        context.subject?.label,
        context.semester?.label,
        context.unit?.label,
        context.lesson?.label,
      ] : [...(grounded?.path ?? []), grounded?.unit?.title, grounded?.lesson?.title])
        .filter(Boolean)
        .map((label, i) => (
          <span key={i}>{label}</span>
        ))}
    </div>
  );
  const resourceActions = (a: Artifact) => (
          <details className="row-menu" onClick={(e)=>{e.stopPropagation();}} onKeyDown={(event) => {
            if (event.key !== "Escape" || !event.currentTarget.open) return;
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }}>
            <summary aria-label={`خيارات ${a.title}`}>
              <Icon name="more" />
            </summary>
            <div>
              <button onClick={() => openArtifact(a.id)}>فتح المورد</button>
              <button onClick={() => openHistory(a.id)}>سجل المستند</button>
              <button
                onClick={(e) => {
                  toggleSaved(a.id);
                  e.currentTarget.closest("details")?.removeAttribute("open");
                }}
              >
                {a.saved ? "إزالة من المحفوظات" : "إضافة إلى المحفوظات"}
              </button>
            </div>
          </details>
  );
  return (
    <>
      {historyId&&state.artifacts.find(a=>a.id===historyId)&&<DocumentHistory
        key={historyId} artifact={state.artifacts.find(a=>a.id===historyId)!} history={historyData}
        close={()=>{if(!historyBusy){setHistoryId(null);historyLoadingId.current=null;}}}
        open={()=>{const id=historyId;setHistoryId(null);openArtifact(id);}}
        action={(action,version)=>void historyAction(action,historyId,version)} busy={historyBusy} error={historyError} />}
      <SourceSectionProvider value={{plan:planLabel,remaining,billing:()=>go("billing")}}>
      <ExtractedShell account={account} page={page === "editor" ? "resources" : ["future","selector","task","config","setup","monthly_exam"].includes(page)?"tools":page as Destination}
        onNavigate={go} onLogout={performLogout} busy={busy} theme={dark?"dark":"light"} onThemeChange={changeTheme}>
      <main ref={main} tabIndex={-1} className={["selector", "task", "config", "setup", "monthly_exam", "future"].includes(page) ? "workspace wizard-page" : "workspace"} data-workspace-page={page} data-generation-active={showGenerating||undefined}>
        {showGenerating && <ToolGenerationState
          title={task === "worksheet"
            ? generationRequested ? "جارٍ إعداد نموذج الإجابة…" : "جارٍ التحقق من الدروس المحددة…"
            : task === "lesson_plan"
              ? generationRequested ? "جارٍ إعداد خطة الدرس…" : "جارٍ التحقق من الدرس المحدد…"
              : "جارٍ إعداد الاختبار…"}
          variant="card"
          description={task === "worksheet" ? worksheetResponseReceived
            ? "نراجع المخرجات ونجهّز ورقة العمل للعرض."
            : generationRequested ? "نُعدّ ورقة العمل وأسئلتها وإجاباتها من الدروس المحددة." : "نتحقق من جاهزية الدروس لإنشاء ورقة العمل."
            : task === "lesson_plan" && generationRequested ? "نرتّب مفاهيم الدرس ونُعدّ خطة جاهزة للمراجعة."
            : task === "exam" ? "نُعدّ أسئلة الاختبار من الدروس المحددة وفق النوع وتوزيع العلامات." : undefined}
          tool={task}
          illustration={task === "worksheet"
            ? <span className="worksheet-generating-art"><ClipboardList/><PencilLine/></span>
            : task === "lesson_plan"
              ? <span className="lesson-plan-generating-art"><BookOpen/><ListChecks/></span>
              : <ToolVisual task={task} size="lg" />}
        />}
{page === "editor" && <p className="save-status" role="status">{artifact && remotelyStored(artifact)?visualSaveStatus:status}</p>}
{page === "home" && <ExtractedDashboard name={account.name} plan={planLabel} remaining={remaining}
          counts={{lesson_plan:createdCount("lesson_plan"),worksheet:createdCount("worksheet"),exam:createdCount("exam"),books:account.setup.teachingPairs.length}}
          artifacts={state.artifacts} open={openTool} go={go} billing={()=>go("billing")} openArtifact={openArtifact} customize={()=>setQuickOpen(true)}>
          {resumeArtifact && <section className="tp-continue tp-daily-resume" aria-labelledby="tp-resume-title">
              <span className="tp-continue-icon" aria-hidden="true"><Icon name="clock" /></span>
              <div>
                <small>{state.lastOpenedArtifactId === resumeArtifact.id ? "آخر مستند فتحته" : "أحدث مستند"}</small>
                <h2 id="tp-resume-title">{resumeArtifact.title}</h2>
                <p>{[resumeArtifact.scope.gradeLabel, resumeArtifact.scope.subjectLabel, resumeArtifact.scope.semesterLabel, ...resumeArtifact.scope.lessonLabels].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="tp-daily-actions">
                <button className="tp-btn-primary" onClick={() => openArtifact(resumeArtifact.id)}>متابعة المستند</button>
                <button className="tp-pill-btn" onClick={() => createAgain(resumeArtifact)}>إنشاء بنفس الإعدادات</button>
              </div>
            </section>}

            {repository?.localDemo && <p className="muted" data-testid="demo-curriculum-notice">{repository.localDemo.notice}</p>}
            {/* Curriculum context — our functional funnel, after the TeachPad order */}
            {!resumeArtifact && <section className="tp-continue" aria-labelledby="tp-continue-title">
              <span className="tp-continue-icon" aria-hidden="true"><Icon name="book" /></span>
              <div>
                {curriculumFixtureMode && hasPickedLesson ? (
                  <>
                    <small>متابعة آخر درس</small>
                    <h2 id="tp-continue-title">{last.lesson?.label}</h2>
                    <p>{last.grade?.label} · {last.subject?.label} · {last.semester?.label}</p>
                  </>
                ) : repository?.localDemo && grounded?.lesson ? (
                  <><small>متابعة خطة Human Evaluation</small><h2 id="tp-continue-title">{grounded.lesson.title}</h2><p>{grounded.grade?.labelAr} · {grounded.subject?.label} · {grounded.semester?.label}</p></>
                ) : (
                  <>
                    <h2 id="tp-continue-title">اختر درسك الأول</h2>
                    <p>ابدأ بالصف والفصل، ثم اختر المادة والدرس الذي تريد التحضير له.</p>
                  </>
                )}
              </div>
              <button
                className="tp-btn-primary"
                type="button"
                onClick={() => {
                  if (!curriculumFixtureMode) {
                    go("books");
                    return;
                  }
                  setRequestedTask(null);
                  if (!hasPickedLesson) {
                    setSelection(emptySelection);
                    setPage("selector");
                    return;
                  }
                  setSelection(state.lastLesson);
                  track("lesson_selected", { lessonId: state.lastLesson.lessonId });
                  setPage("task");
                }}
              >
                {curriculumFixtureMode && hasPickedLesson ? "متابعة" : "اختيار درس"} <Icon name="arrow" />
              </button>
            </section>}
            <section aria-labelledby="tp-materials-title">
              <div className="tp-section-head">
                <h2 id="tp-materials-title">موادي التدريسية</h2>
                <button
                  className="tp-text-btn"
                  type="button"
                  onClick={() => {
                    setSelection(emptySelection);
                    setRequestedTask(null);
                    setPage("selector");
                  }}
                >
                  اختيار درس آخر <Icon name="arrow" />
                </button>
              </div>
              <div className="tp-materials-grid">
                {curriculum.flatMap((g) =>
                  g.subjects
                    .filter((subject) =>
                      account.setup.teachingPairs.includes(`${g.id}/${subject.id}`),
                    )
                    .map((subject) => (
                      <button
                        className="tp-material"
                        key={`${g.id}-${subject.id}`}
                        type="button"
                        onClick={() => {
                          setSelection({
                            gradeId: g.id,
                            subjectId: subject.id,
                            semesterId: subject.semesters[0].id,
                            unitId: "",
                            lessonId: "",
                          });
                          setRequestedTask(null);
                          setPage("selector");
                        }}
                      >
                        <span className="tp-tile" aria-hidden="true"><Icon name={subject.id === "math" ? "math" : "science"} /></span>
                        <span className="tp-material-copy">
                          <strong>{subject.label}</strong>
                          <small>{g.label}</small>
                        </span>
                        <Icon name="arrow" />
                      </button>
                    )),
                )}
                {!curriculumFixtureMode &&
                  rememberedPaths.map((path) => (
                    <button
                      className="tp-material"
                      key={path.key}
                      type="button"
                      onClick={() => {
                        setOfficialSelection(path.coordinates);
                        setRequestedTask(null);
                        setPage("selector");
                      }}
                    >
                      <span className="tp-tile" aria-hidden="true"><Icon name="book" /></span>
                      <span className="tp-material-copy">
                        <strong>{path.label}</strong>
                      </span>
                      <Icon name="arrow" />
                    </button>
                  ))}
              </div>
            </section>
          </ExtractedDashboard>}
        {page === "tools" && <ToolCatalog open={openTool} remaining={remaining} billing={() => go("billing")} />}
        {page === "books" && (
          <Books
            selection={officialSelection} settings={() => account.provider === "local" && !account.setup.completed ? location.assign("/onboarding?teaching=1") : go("account")}
            startGrounded={(scope, type) => {
              setOfficialSelection(scope);
              setRequestedTask(type);
              history.replaceState(null, "", "/app/create/" + (type === "lesson_plan" ? "lesson-plan" : type) + queryFor(scope));
              setupIntent(type, scope, requestedDocumentType);
            }}
            start={(chosen, type) => {
              setSelection(chosen);
              setState((s) => ({ ...s, lastLesson: chosen, hasPickedLesson: true }));
              track("lesson_selected", { lessonId: chosen.lessonId });
              setupIntent(type, chosen, requestedDocumentType);
            }}
          />
        )}
        {page === "assistant" && <Assistant />}
        {page === "future" && (
          <FutureToolPage
            key={futureTool}
            tool={futureTool}
            back={() => go("tools")}
          />
        )}
        {page === "billing" && (curriculumFixtureMode ?
          <SourcePlan plan={planLabel} remaining={remaining} subscribe={() => setPaywall(true)} /> :
          <TeacherPlan usage={usage} refresh={refreshUsage} send={curriculumSession!.request} />
        )}
        {!curriculumFixtureMode&&page==='selector'&&<p role="status">جار تحميل سياق التدريس…</p>}
        {curriculumFixtureMode && page === "selector" && (
          <ToolPageShell tool="exam" enabled={requestedTask==='exam'} title="إنشاء اختبار" subtitle="اختر المادة والفصل الدراسي والدروس المطلوبة للاختبار."
            step={1} illustration={<ToolVisual task="exam" size="lg" />} onBack={()=>go("tools")} onAssistant={()=>go("assistant")}>
            {requestedTask!=="exam"&&<><div className="wizard-step">
              <span>الخطوة 1 من 2</span>
              <progress value="1" max="2" aria-label="تقدم الإعداد" />
            </div>
            <div className="tool-heading">
              {requestedTask && <ToolVisual task={requestedTask} />}
              <div>
                <h1>{requestedTask ? `إنشاء ${taskLabels[requestedTask]}` : "اختر الدرس"}</h1>
                <p className="muted">اختر ما ستدرسه. سنجهز المصدر تلقائياً.</p>
              </div>
            </div>
            </>}<label className="lesson-search">
              البحث في دروس النسخة التجريبية
              <input
                type="search"
                value={lessonQuery}
                onChange={(e) => setLessonQuery(e.target.value)}
                placeholder="مثال: الأعداد النسبية أو الخلية"
              />
            </label>
            {lessonQuery.trim() && (
              <div className="resource-list">
                {(() => {
                  const matches = lessonIndex.filter(({ lesson, path }) =>
                    `${lesson.label} ${path}`.includes(lessonQuery.trim()),
                  );
                  return matches.length ? (
                    matches.map((match) => (
                      <div className="resource-row" key={match.lesson.id}>
                        <button
                          className="resource-open"
                          onClick={() => {
                            setSelection(match.selection);
                            setLessonQuery("");
                          }}
                        >
                          <strong>{match.lesson.label}</strong>
                          <small>{match.path}</small>
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="empty" role="status">
                      لم نجد درساً مطابقاً
                    </p>
                  );
                })()}
              </div>
            )}
            {breadcrumb}
            <section className="panel">
              <h2>
                <span className="step">١</span> الصف
              </h2>
              <div className="choices">
                {curriculum.map((g) => (
                  <button
                    aria-pressed={g.id === selection.gradeId}
                    className={g.id === selection.gradeId ? "selected" : ""}
                    key={g.id}
                    onClick={() =>
                      setSelection((s) => cascade(s, "gradeId", g.id))
                    }
                  >
                    {g.id === selection.gradeId && <Icon name="check" />}
                    {g.label}
                  </button>
                ))}
              </div>
              {context.grade && (
                <>
                  <h2>
                    <span className="step">٢</span> المادة
                  </h2>
                  <div className="choices">
                    {context.grade.subjects.map((subject) => (
                      <button
                        className={
                          subject.id === selection.subjectId ? "selected" : ""
                        }
                        aria-pressed={subject.id === selection.subjectId}
                        key={subject.id}
                        onClick={() =>
                          setSelection((s) =>
                            cascade(s, "subjectId", subject.id),
                          )
                        }
                      >
                        {subject.id === selection.subjectId && "✓ "}
                        {subject.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {context.subject && (
                <>
                  <h2>
                    <span className="step">٣</span> الفصل الدراسي
                  </h2>
                  <div className="choices">
                    {context.subject.semesters.map((semester) => (
                      <button
                        className={
                          semester.id === selection.semesterId ? "selected" : ""
                        }
                        aria-pressed={semester.id === selection.semesterId}
                        key={semester.id}
                        onClick={() =>
                          setSelection((s) =>
                            cascade(s, "semesterId", semester.id),
                          )
                        }
                      >
                        {semester.id === selection.semesterId && "✓ "}
                        {semester.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {context.semester && (
                <>
                  <h2>
                    <span className="step">٤</span> الوحدة
                  </h2>
                  <div className="choices">
                    {context.semester.units.map((unit) => (
                      <button
                        className={
                          unit.id === selection.unitId ? "selected" : ""
                        }
                        aria-pressed={unit.id === selection.unitId}
                        key={unit.id}
                        onClick={() =>
                          setSelection((s) => cascade(s, "unitId", unit.id))
                        }
                      >
                        {unit.id === selection.unitId && "✓ "}
                        {unit.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {context.unit && (
                <>
                  <h2>
                    <span className="step">٥</span> الدرس
                  </h2>
                  <div className="lesson-grid">
                    {context.unit.lessons.map((lesson, i) => (
                      <button
                        className={
                          lesson.id === selection.lessonId ? "selected" : ""
                        }
                        aria-pressed={lesson.id === selection.lessonId}
                        key={lesson.id}
                        onClick={() =>
                          setSelection((s) => cascade(s, "lessonId", lesson.id))
                        }
                      >
                        <span className="lesson-number">{i + 1}</span>
                        {lesson.label}
                        {lesson.id === selection.lessonId && <Icon name="check" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
            <div className="sticky-action">
              <small>
                {context.lesson ? (
                  <button
                    className="text-button"
                    onClick={() => setShowSource(true)}
                  >
                    معاينة مصدر الدرس
                  </button>
                ) : (
                  "اختر الدرس للمتابعة"
                )}
              </small>
              <button
                className="primary"
                disabled={!context.lesson}
                onClick={selectLesson}
              >
                التالي <Icon name="arrow" />
              </button>
            </div>
          </ToolPageShell>
        )}
        {page === "task" && (
          <section className="tp-wizard-flow tp-wizard-task">
            <button className="back" onClick={() => setPage("selector")}>
              <Icon name="back" /> تغيير الدرس
            </button>
            {breadcrumb}
            <h1>ماذا تريد أن تنشئ؟</h1>
            <p className="muted">
              اختر ما يناسب حصتك. يمكنك تخصيصه في الخطوة التالية.
            </p>
            <div className="task-grid">
              {(developmentAllowed ? tasks : creationTasks).map((type) => (
                <button
                  className={`task-card tone-${cards[type].tone}`}
                  style={toolAccentStyle(type)}
                  key={type}
                  onClick={() => setupIntent(type, curriculumFixtureMode ? selection : officialSelection)}
                >
                  <span className="task-icon">
                    <Icon name={cards[type].icon} />
                  </span>
                  <h2>{taskLabels[type]}</h2>
                  <p>{descriptions[type]}</p>
                  <span className="task-next">
                    تجهيز {taskLabels[type]} <Icon name="arrow" />
                  </span>
                </button>
              ))}
              {monthlyPilotAvailable && (
                <button
                  className="task-card tone-indigo"
                  style={toolAccentStyle("exam")}
                  onClick={() => setup({ task: "exam", documentType: "monthly_exam", selection: curriculumFixtureMode ? selection : officialSelection })}
                >
                  <span className="task-icon">
                    <Icon name={cards.exam.icon} />
                  </span>
                  <h2>اختبار شهري</h2>
                  <p>اختبار مدرسي رسمي وفق المخطط المعتمد</p>
                  <span className="task-next">
                    تجهيز اختبار شهري <Icon name="arrow" />
                  </span>
                </button>
              )}
            </div>
            {monthlyPilotAvailable && (
              <button className="text-button" type="button" onClick={() => setPage("monthly_exam")}>
                معاينة محلية للاختبار الشهري (بدون إنشاء)
              </button>
            )}
            {curriculumFixtureMode && (            <div className="source-note">
              <Icon name="book" />
              <span>
                المصدر معروف مسبقاً
                <strong>{context.lesson?.sourceLabel}</strong>
                <small>
                  أمثلة تعليمية مصطنعة للعرض؛ ليست نسخة رسمية من المنهاج.
                </small>
              </span>
              <button onClick={() => setShowSource(true)}>
                معاينة مصدر الدرس
              </button>
            </div>)}
          </section>
        )}
        {page === "monthly_exam" && (
          <>
            <button className="back" onClick={() => setPage("task")}>
              <Icon name="back" /> تغيير نوع المورد
            </button>
            {breadcrumb}
            <MonthlyExamTeacherPanel
              lessonId="lesson-01-01"
              unitLabel={monthlyUnitLabel}
              schoolName={account.setup.school}
            />
          </>
        )}
        {developmentAllowed && ["task","editor"].includes(page) && <p className="notice" role="status" data-testid="development-source-badge">{developmentSourceBadge}</p>}
        {page === "setup" && (
          <ToolSetup
            task={task}
            tone={task === "lesson_plan" ? "blue" : "emerald"}
            step={setupStep}
            grades={curriculum}
            selection={selection}
            bookLabel={setupBook?.titleAr}
            bookEdition={setupBook?.editionLabel}
            units={setupUnits}
            lessons={setupLessons}
            pick={setupPick}
            config={config}
            setConfig={setConfig}
            onCancel={() => go("tools")}
            onNext={setupNext}
            onBack={() => setSetupStep(1)}
            onGenerate={setupGenerate}
            onAssistant={() => go("assistant")}
            onPickLesson={setupPickLesson}
            busy={busy}
            canGenerate={
              task !== "worksheet" || config.rows.some((row) => row.enabled)
            }
          />
        )}
        {page==='config'&&task!=='exam'&&capturedWizard&&repository&&teacherPaths&&<ToolFlow retrying={task==='lesson_plan'&&canRetryGenerationFailure(failure)}
          tool={task} step={setupStep}
          groups={curriculumToolGroups(repository,teacherPaths,officialSelection,config.lessonIds,task,next=>changeCreationContent(next),developmentAllowed)}
          config={config} setConfig={setConfig} back={()=>go('tools')} previous={()=>setSetupStep(1)} next={()=>setSetupStep(2)}
          generate={()=>void generate()} assistant={()=>go('assistant')} busy={busy}
          clearLessons={()=>changeCreationContent({...officialSelection,unitId:undefined,unitIds:[],lessonId:undefined,lessonIds:[]})}
          canGenerate={sourceAllowsGeneration&&(task==='lesson_plan'||questionCount>0)}
          note={busy?null:failure?failureMessage[failure]??'تعذر إنشاء المستند.':!config.lessonIds.length?'اختر درسًا واحدًا على الأقل.':readinessError?'تعذر التحقق من المحتوى.':!sourceReadiness?'جار التحقق من جاهزية المصدر…':sourceReadiness.ready?'المحتوى المحدد جاهز للإنشاء.':sourceReadiness.canPrepare?'سنجهز محتوى الدروس المحددة تلقائيًا عند الإنشاء.':'المصدر يحتاج إلى مراجعة قبل الإنشاء.'}
        />}
        {page === "config" && (task==='exam'||!capturedWizard) && (
          <ToolPageShell tool="exam" enabled={task==='exam'} title="إنشاء اختبار" subtitle="اختر الدروس ونوع الاختبار، ثم خصّص الأسئلة والعلامات."
            step={config.lessonIds.length?2:1} illustration={<ToolVisual task="exam" size="lg" />} onBack={()=>go("tools")} onAssistant={()=>go("assistant")}><section className={task==='exam'?"tp-wizard-config exam-tool-config":"tp-wizard-flow tp-wizard-config"}>
            {task!=="exam"&&(curriculumFixtureMode ? <><button className="back" onClick={()=>setPage("task")} disabled={busy}><Icon name="back" /> تغيير نوع المورد</button>{breadcrumb}</> :
              <button className="back" onClick={()=>go("tools")} disabled={busy}><Icon name="back" /> رجوع إلى الأدوات</button>)}
            {task!=="exam"&&<div className="tool-heading"><div><h1>إنشاء مستند</h1><p className="muted">اختر المحتوى، وسنجهز مستندك تلقائياً.</p></div></div>}
            {curriculumFixtureMode && fixtureContexts.length > 1 && (() => {
              const key = (c: { gradeId: string; subjectId: string; semesterId: string }) => `${c.gradeId}/${c.subjectId}/${c.semesterId}`;
              const activeKey = key({ gradeId: selection.gradeId, subjectId: selection.subjectId, semesterId: selection.semesterId });
              return <div className="fixture-context-picker" data-field="السياق الدراسي" role="group" aria-label="السياق الدراسي">
                <span className="fixture-context-label">السياق</span>
                <div className="fixture-context-chips">
                  {fixtureContexts.map((entry) => { const value = resolve(entry); const selectedEntry = key(entry) === activeKey; return <button key={key(entry)} type="button" aria-pressed={selectedEntry}
                    onClick={() => {
                      if (selectedEntry) return;
                      setSelection(entry);
                      setConfig(current => ({ ...current, lessonIds: [] }));
                    }}>{value.grade?.label} · {value.subject?.label}</button>; })}
                </div>
              </div>;
            })()}
            {!curriculumFixtureMode&&task!=="exam"&&<fieldset className="creation-context" disabled={busy}>
              <legend className="sr-only">اختر الأداة</legend>
              <div className="creation-tools" role="group" aria-label="اختر الأداة">{(["worksheet","exam","lesson_plan"] as Task[]).map(t=><button key={t} type="button" aria-pressed={task===t} onClick={()=>changeCreationContent(officialSelection,t)}>{taskLabels[t]}</button>)}</div>
            </fieldset>}
            {/* Content first: the teaching context is already known, so the
                teacher lands straight on unit/lesson multi-select. */}
            <section data-source-node={task==='exam'||undefined} className={task==='exam'?toolSectionClass:"panel config-content"} aria-label="اختر المحتوى">
              <div className="config-content-head"><h2>اختر المحتوى</h2><small>{config.lessonIds.length?`${latinDigits(config.lessonIds.length)} دروس محددة`:"اختر درساً واحداً على الأقل"}</small></div>
              {!curriculumFixtureMode&&<TeacherCurriculum compact multiple showBookContext={task==="exam"} selection={officialSelection} change={changeCreationContent}/>}
              {curriculumFixtureMode&&task!=='lesson_plan'&&<ContentPicker compact units={examUnits.map(u=>({...u,title:u.label,lessons:u.lessons.map(l=>({...l,title:l.label}))}))} selected={config.lessonIds}
                rememberKey={`creation-open-unit:${account.id}:${selection.subjectId}`}
                initialUnitId={selection.unitId || (state.lastLesson.subjectId===selection.subjectId?state.lastLesson.unitId:undefined)}
                change={ids=>{
                  setConfig(c=>({...c,lessonIds:ids}));
                  setState(current=>({...current,creationSelections:{...current.creationSelections,[creationSelectionKey(task,selection)]:ids}}));
                  const unit=examUnits.find(u=>u.lessons.some(l=>l.id===ids[0]));
                  if(unit){setSelection(c=>({...c,unitId:unit.id,lessonId:ids[0]??''}));}
                }}/>}
            </section>
            {task === "exam" && (
              <fieldset data-source-node className={`exam-type-picker ${toolSectionClass}`} data-testid="document-type-indicator">
                <legend className="exam-type-legend">
                  <span>نوع الاختبار</span>
                  <small>اختر نوع الاختبار المطلوب إنشاؤه.</small>
                </legend>
                <p data-testid="subject-assessment-scheme">نظام تقييم المادة: {schoolScheme.totalMarks} علامة</p>
                {schoolScheme.nonGeneratedComponents.map(component=><p key={component.id}>{component.label}: {component.marks} علامة — خارج نطاق توليد الاختبارات</p>)}
                {schoolPolicy&&<p>العلامة المقترحة: {schoolPolicy.marks}</p>}
                <div className="exam-type-options exam-type-chips" role="radiogroup" aria-label="نوع الاختبار">
                  {examTypeOptions.filter(option=>option.enabled&&isSchoolAssessment(option.value)&&resolveSchoolAssessment(option.value,schoolScope)).map((option) => {
                    const card = examTypeCards[option.value];
                    const marks = isSchoolAssessment(option.value) ? resolveSchoolAssessment(option.value,schoolScope)?.marks : undefined;
                    return (
                      <label
                        className={`exam-type-option${option.enabled ? "" : " exam-type-option--soon"}${option.value === recommendedExamType ? " exam-type-option--suggested" : ""}`}
                        key={option.value}
                        data-exam-type={option.value}
                        data-recommended={option.value === recommendedExamType ? "true" : undefined}
                      >
                        <input
                          type="radio"
                          name="exam-document-type"
                          value={option.labelAr}
                          aria-label={option.labelAr}
                          checked={documentType === option.value}
                          disabled={!option.enabled || busy}
                          onChange={() => selectExamType(option.value)}
                        />
                        <span className="exam-type-copy">
                          <span className="exam-type-title">
                            <strong>{isSchoolAssessment(option.value)?schoolAssessmentLabels[option.value]:option.labelAr}</strong>
                            {card.badge && <span className="exam-type-badge">{card.badge}</span>}
                          </span>
                          <small className="exam-type-marks">{marks!==undefined?marks+" علامة":card.description}</small>
                          {option.value === recommendedExamType && <span className="exam-type-badge exam-type-badge--suggested">مقترح</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <details className="creation-options"><summary>إعدادات إضافية (اختياري)</summary>
            <fieldset disabled={busy} className="config-fieldset" onChangeCapture={event=>{
              const field=(event.target as HTMLElement).closest('[data-preference-field]')?.getAttribute('data-preference-field') as keyof Config|null;
              if(field)explicitConfig.current.add(field);
            }}>
              <div className="setup-layout">
                <div>
                  {task === "lesson_plan" ? (
                    <section className="panel">
                      <h2>إعداد خطة الدرس</h2>
                      <p>
                        الأهداف، التمهيد، أنشطة المعلم والطلبة، التقويم والواجب.
                      </p>
                      <label>
                        مدة الحصة بالدقائق
                        <input
                          type="number"
                          min="20"
                          max="120"
                          data-preference-field="duration" value={config.duration}
                          onChange={(e) =>
                            setConfig((c) => ({
                              ...c,
                              duration: Math.max(
                                20,
                                Math.min(120, +e.target.value),
                              ),
                            }))
                          }
                        />
                      </label>
                      <label>
                        طريقة التدريس
                        <select
                          data-preference-field="approach" value={config.approach}
                          onChange={(e) =>
                            setConfig((c) => ({
                              ...c,
                              approach: e.target.value,
                            }))
                          }
                        >
                          {["تلقائي", "تعلم نشط", "تعلم تعاوني"].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <p className="notice">
                        يمكنك مراجعة التحضير وتعديله قبل استخدامه.
                      </p>
                    </section>
                  ) : (
                    <section data-source-node={task==='exam'||undefined} className={task==='exam'?toolSectionClass:"panel"}>
                      <h2>توزيع الأسئلة</h2>
                      {config.rows.map((row, index) => (
                        <div
                          className={
                            "mix-row " + (!row.enabled ? "inactive" : "")
                          }
                          key={row.type}
                          data-preference-field="rows" data-question-type={row.type}
                        >
                          <div className="mix-row-head">
                            <label className="mix-name">
                              <input
                                type="checkbox"
                                checked={row.enabled}
                                onChange={(e) =>
                                  setConfig((c) => ({
                                    ...c,
                                    rows: c.rows.map((r, i) =>
                                      i === index
                                        ? { ...r, enabled: e.target.checked }
                                        : r,
                                    ),
                                  }))
                                }
                              />
                              <span>{typeLabels[row.type]}</span>
                            </label>
                            <span className="mix-row-kind">نوع السؤال</span>
                          </div>
                          <div className="mix-inputs">
                            {(["count", "marks"] as const).map((key) => (
                              <NumberStepper key={key}
                                label={key === "count" ? "عدد الأسئلة" : "علامة السؤال"}
                                field={`${key === "count" ? "عدد" : "علامة"} ${typeLabels[row.type]}`}
                                value={row[key]} disabled={!row.enabled}
                                setValue={(value) => setConfig((c) => ({
                                  ...c, rows: c.rows.map((item, i) => i === index ? { ...item, [key]: value } : item),
                                }))}
                              />
                            ))}
                            <div className="mix-total-cell">
                              <span>العلامات</span>
                              <strong>
                                {latinDigits(row.enabled ? row.count * row.marks : 0)}
                                <small> {marksNoun(row.enabled ? row.count * row.marks : 0)}</small>
                              </strong>
                            </div>
                          </div>
                        </div>
                      ))}
                    </section>
                  )}
                  <details data-source-node={task==='exam'||undefined} className={task==='exam'?toolSectionClass:"panel"}>
                    <summary>تخصيص إضافي</summary>
                    <label>
                      تعليمات إضافية
                      <textarea
                        data-preference-field="instructions" value={config.instructions}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            instructions: e.target.value,
                          }))
                        }
                        placeholder="مثال: استخدم جدولًا من الدرس"
                      />
                    </label>
                    {curriculumFixtureMode&&<label className="check">
                      <input
                        type="checkbox"
                        checked={simulateFailure}
                        onChange={(e) => setSimulateFailure(e.target.checked)}
                      />
                      محاكاة فشل الإنشاء للاختبار
                    </label>}
                  </details>
                </div>
                <section data-source-node={task==='exam'||undefined} className={`summary-panel ${task==='exam'?toolSectionClass:"panel"}`}>
                  <h2>
                    {task === "lesson_plan"
                      ? "ملخص التحضير"
                      : task === "exam"
                        ? "ملخص الاختبار"
                        : "ملخص الورقة"}
                  </h2>
                  {task === "exam" && (
                    <>
                      <label>
                        العلامة الكلية
                        <input
                          type="number"
                          min="1"
                          max="200"
                          data-preference-field="target" value={config.target}
                          onChange={(e) =>
                            setConfig((c) => ({
                              ...c,
                              target: Math.max(
                                1,
                                Math.min(200, +e.target.value),
                              ),
                            }))
                          }
                        />
                      </label>
                      <label>
                        مدة الاختبار بالدقائق
                        <input
                          type="number"
                          min="5"
                          max="180"
                          data-preference-field="duration" value={config.duration}
                          onChange={(e) =>
                            setConfig((c) => ({
                              ...c,
                              duration: Math.max(
                                5,
                                Math.min(180, +e.target.value),
                              ),
                            }))
                          }
                        />
                      </label>
                    </>
                  )}
                  {task !== "lesson_plan" && (
                    <>
                      <div className={`total ${task === "exam" && total !== config.target ? "total-warning" : "total-valid"}`} data-testid="mix-total">
                        <bdi dir="ltr">{total}{task === "exam" && <small> / {config.target}</small>}</bdi>
                        <Icon name={task === "exam" && total !== config.target ? "info" : "valid"} />
                        <span>{marksPhrase(total)} · {questionCountPhrase(questionCount)}</span>
                      </div>
                      {task === "exam" && total !== config.target && (
                        <p role="alert" className="warning">
                          {total < config.target
                            ? `تبقى ${marksPhrase(config.target - total)} لإكمال العلامة الكلية`
                            : `المجموع يزيد ${marksPhrase(total - config.target)} عن المطلوب`}
                        </p>
                      )}
                      <label>
                        المستوى
                        <select
                          data-preference-field="difficulty" value={config.difficulty}
                          onChange={(e) =>
                            setConfig((c) => ({
                              ...c,
                              difficulty: e.target.value,
                            }))
                          }
                        >
                          {["سهل", "متوازن", "متقدم"].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  {task === "exam" ? (
                    <div className="exam-summary-grid" data-testid="exam-summary-grid">
                      <div className="exam-summary-item">
                        <span>نوع الاختبار:</span> <strong>{examTypeLabel(documentType)?.replace(/^اختبار\s+/u, "") ?? "—"}</strong>
                      </div>
                      <div className="exam-summary-item">
                        <span>العلامة:</span> <strong>{latinDigits(config.target)}</strong>
                      </div>
                      <div className="exam-summary-item">
                        <span>المدة:</span> <strong>{latinDigits(config.duration)} دقيقة</strong>
                      </div>
                      <div className="exam-summary-item">
                        <span>عدد الفقرات:</span> <strong>{latinDigits(questionCount)}</strong>
                      </div>
                      <div className="exam-summary-item">
                        <span>المستوى:</span> <strong>{config.difficulty}</strong>
                      </div>
                      <div className="exam-summary-item">
                        <span>الدروس:</span> <strong>{latinDigits(config.lessonIds.length)}</strong>
                      </div>
                    </div>
                  ) : (
                    <p>{latinDigits(config.lessonIds.length)} دروس محددة</p>
                  )}
                  <small>المصدر: {curriculumFixtureMode ? context.lesson?.sourceLabel : grounded?.selected?.book.title}</small>
                  {!curriculumFixtureMode && task !== "exam" && <p className="muted">{visualPilot
                    ? "سنستخدم محتوى الدروس المحددة لإعداد مستندك."
                    : "سنستخدم محتوى الدروس المحددة لإعداد مستندك."}</p>}
                  {task === "exam" && (
                    <div className="exam-header-preview" data-testid="exam-header-preview" aria-label="معاينة رأس الاختبار">
                      <div className="exam-header-preview-head">
                        <strong>معاينة رأس الاختبار</strong>
                        <small>معاينة فقط</small>
                      </div>
                      <div
                        className="exam-header-preview-sheet"
                        dangerouslySetInnerHTML={{ __html: examHeaderPreviewHtml }}
                      />
                    </div>
                  )}
                </section>
              </div>
            </fieldset></details>
            {!curriculumFixtureMode&&<section data-source-node={task==='exam'||undefined} className={task==='exam'?toolSectionClass:"panel"} aria-label="جاهزية الدروس" data-testid="lesson-readiness">
              {!config.lessonIds.length?<p>اختر درساً واحداً على الأقل.</p>:!sourceReadiness&&!readinessError?<p role="status">جار التحقق من المحتوى المحدد…</p>:readinessError?<p role="alert">تعذر التحقق من المحتوى. حاول مرة أخرى.</p>:sourceReadiness&&<>
                <p role="status">{sourceReadiness.ready?"المحتوى المحدد جاهز":sourceReadiness.canPrepare?"سنجهز محتوى الدروس تلقائياً عند الإنشاء.":"بعض الدروس تحتاج إلى مراجعة قبل الإنشاء."}</p>
                {!sourceReadiness.ready&&!sourceReadiness.canPrepare&&<ul>{sourceReadiness.lessons.filter(l=>l.status!=="READY").map(l=><li key={l.lessonId}><strong>{l.lessonTitle}</strong> — {l.unitTitle} — الصفحات <bdi>{readinessPageLabel(l.pages)}</bdi></li>)}</ul>}
              </>}

            </section>}
            {failure && (
              <div className="warning" role="alert">
                <strong>تعذر إنشاء المحتوى</strong>
                <p>{failureMessage[failure] ?? "تعذر إنشاء المستند. احتفظنا باختيارك ولم يُخصم من رصيدك."}</p>
                <p>{canRetryGenerationFailure(failure)
                  ? "لم ينشأ مستند جديد ولم يُخصم من رصيدك. تحقق من أعمالك قبل إعادة المحاولة."
                  : "احتفظنا بالدروس التي اخترتها. عد إلى الإعدادات لتعديل الاختيار؛ لم يُخصم من رصيدك."}</p>
                <button onClick={() => setFailure(null)}>
                  العودة للإعدادات
                </button>
              </div>
            )}
            <div className="sticky-action">
              <div>
                <strong>تستهلك عملية إنشاء واحدة</strong>
                <small>متبقي {remaining} عمليات إنشاء</small>
              </div>
              <button
                className="primary"
                disabled={
                  busy ||
                  (!curriculumFixtureMode&&!sourceAllowsGeneration&&!failure) ||
                  !config.lessonIds.length ||
                  (task !== "lesson_plan" && !questionCount) ||
                  (task === "exam" && total !== config.target) ||
                  (!curriculumFixtureMode && !developmentAllowed && task === "exam" && !documentType) ||
                  (task === "exam" && !documentType)
                }
                onClick={() => {
                  if(failure&&!canRetryGenerationFailure(failure)){setFailure(null);return;}
                  void generate();
                }}
              >
                {busy
                  ? "جارٍ الإنشاء..."
                  : failure&&canRetryGenerationFailure(failure)
                    ? "إعادة المحاولة"
                    : failure
                      ? "تعديل الاختيار"
                    : "إنشاء"}
                <Icon name="arrow" />
              </button>
            </div>
          </section></ToolPageShell>
        )}
        {page === "editor" && artifact && (<>
          {import.meta.env.DEV&&account.provider==='local'&&curriculumSession&&remoteArtifactIds.current.has(artifact.id)&&artifact.type!=='worksheet'&&
            <DevDocumentReview key={`review-${artifact.id}`} artifact={artifact} send={curriculumSession.request}/>}
          <Editor
            key={artifact.id}
            artifact={artifact}
            requestWorksheetPdf={artifact.type==='worksheet'&&remotelyStored(artifact)?curriculumSession?.request:undefined}
            requestLessonPlanPdf={artifact.type==='lesson_plan'&&remotelyStored(artifact)?curriculumSession?.request:undefined}
            requestExamPdf={artifact.type==='exam'&&remotelyStored(artifact)?curriculumSession?.request:undefined}
            update={updateArtifact}
            quickCommit={value=>commitQuickEdit(artifact.id,value)}
            duplicateDocument={()=>void historyAction('duplicate',artifact.id)}
            saveVersion={final=>void historyAction(final?'finalize':'save',artifact.id)}
            showHistory={()=>openHistory(artifact.id)}
            historyBusy={historyBusy}
            back={() => createAgain(artifact)}
          />
        </>)}
        {page === "workshops" && <SourceWorkshops back={()=>go("tools")}/>}
        {inLibrary && <SourceResources saved={savedOnly} artifacts={filteredResources} total={resourceScope.length}
          query={resourceQuery} setQuery={setResourceQuery} type={resourceType} setType={setResourceType} pair={resourcePair} setPair={setResourcePair}
          pairs={[...new Map(resourceScope.map(({scope})=>[scope.gradeId+"/"+scope.subjectId,scope.gradeLabel+" · "+scope.subjectLabel])).entries()]}
          open={openHistory} save={toggleSaved} home={()=>go("home")} actions={resourceActions}/>}
        {page === "account" && <SourceSettings billing={()=>go("billing")} profile={<AccountDetails account={account} save={saveProfile} logout={performLogout} />} preferences={<TeacherPreferences preferences={state.teacherPreferences??[]} action={preferenceControl} error={preferenceError} />} appearance={back=><SourceAppearance theme={theme} change={changeTheme} back={back}/>}/>}
        {!["home","tools","books","resources","saved","account","billing","assistant","workshops"].includes(page) && <div className="page-footnote">
          {curriculumFixtureMode ? "نموذج أولي · المحتوى والمنهاج المعروضان أمثلة تجريبية غير معتمدة" : "فهرس المنهاج الفلسطيني · بيانات الكتب من المصادر الرسمية"}
        </div>}
      </main>
      </ExtractedShell></SourceSectionProvider>
      {quickOpen && (
        <QuickAccess
          shortcuts={shortcuts}
          save={(items) => {
            setState((s) => ({ ...s, shortcuts: items }));
            setQuickOpen(false);
          }}
          close={() => setQuickOpen(false)}
        />
      )}
      {showSource && context.lesson && sourceBook && (
        <Modal close={() => setShowSource(false)}>
          <p className="eyebrow">مصدر الدرس</p>
          <h2 id="dialog-title">{context.lesson.label}</h2>
          <p>{sourceBook.titleAr}</p>
          <p className="muted">{sourceBook.editionLabel} · {context.semester?.label}</p>
          {sourceBook.synthetic && <p className="notice">طبعة تجريبية للعرض.</p>}
          <p>{pageReferences.length ? pageReferences.join(" · ") : "يتوفر عنوان الدرس في الفهرس."}</p>
        </Modal>
      )}
      <Toast message={toast} dismiss={() => setToast("")} />
      {paywall && (
        <Modal close={() => setPaywall(false)}>
          <span className="demo-badge">عرض تجريبي</span>
          <h2 id="dialog-title">
            {!curriculumFixtureMode && (usage?.status==='cost_limit'||failure==='TEACHER_COST_LIMIT') ? "وصلت إلى حد الاستخدام الشهري" : !curriculumFixtureMode && usage?.status==='expired' ? "انتهت صلاحية خطتك" : remaining === 0 ? "استُنفد رصيد الإنشاء" : "خطة المعلم"}
          </h2>
          <p>
            يمكنك متابعة استخدام جميع أعمالك السابقة مجاناً. لإنشاء محتوى جديد،
            اختر الخطة المناسبة.
          </p>
          {!curriculumFixtureMode&&usageError&&<p role="alert">تعذر التحقق من رصيدك. أعد تحميل الصفحة قبل المحاولة مجدداً.</p>}
          <button className="primary" onClick={()=>{setPaywall(false);go("billing");}}>{usage?.plan==='paid'?'تجديد الاشتراك':'ترقية الخطة'}</button>
        </Modal>
      )}
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
const path = location.pathname.replace(/\/$/, "") || "/";
if (["/", "/landing"].includes(path)) {
  void import("./features/Landing").then(({ Landing }) => root.render(<Landing />));
} else if (["/contact", "/faq", "/privacy", "/terms"].includes(path)) {
  void import("./features/PublicInfo").then(({ PublicInfo }) => root.render(<PublicInfo path={path} />));
} else if (import.meta.env.DEV && (path === "/dev/grounding" || path.startsWith("/dev/curriculum/review/"))) {
  void import("./features/TextbookGroundingDev").then(({ TextbookGroundingDev }) =>
    root.render(<TextbookGroundingDev edition={path === "/dev/grounding" ? undefined : path.split("/").at(-1)} />));
} else if (import.meta.env.DEV && path === "/dev/design-showcase") {
  void import("./features/DesignShowcase.tsx").then(({ DesignShowcase }) => root.render(<DesignShowcase />));
} else if (import.meta.env.DEV && path === "/dev/assessment-preview") {
  void import("./features/AssessmentPreview").then(({ AssessmentPreview }) => root.render(<AssessmentPreview />));
} else if (import.meta.env.DEV && path === "/dev/prompt-preview") {
  void import("./features/PromptPreview").then(({ PromptPreview }) => root.render(<PromptPreview />));
} else if (import.meta.env.DEV && (path.startsWith("/dev/dashboard-concept") || path === "/dev/dashboard-concepts")) {
  void import("./features/dev-dashboard-concepts/DevDashboardRoutes").then(({ DevDashboardRoutes }) =>
    root.render(<DevDashboardRoutes />),
  );
} else if (import.meta.env.DEV && ["/dev/curriculum", "/dev/generation-preview"].includes(location.pathname)) {
  void import("./features/CurriculumDev.tsx").then(({ CurriculumDev }) =>
    root.render(<CurriculumDev preview={location.pathname === "/dev/generation-preview"} />),
  );
} else {
  const params = new URLSearchParams(location.search);
  const deepTool = (Object.keys(firstResourcePaths) as FirstResource[]).find((id) => firstResourcePaths[id] === path);
  const tool = /^(?:\/app)?\/books(?:\/|$)/.test(path) ? "books" : deepTool ?? /^\/app\/create\/(presentation|notes|activity|writing)$/.exec(path)?.[1] ?? params.get("tool");
  const initialDocumentType = tool === "exam" ? documentTypeFromSearch(location.search) : undefined;
  void import("./features/auth/AuthGate").then(({ AuthGate }) =>
    void import("./features/ErrorBoundary").then(({ ErrorBoundary }) => root.render(
      <ErrorBoundary>
        <AuthGate path={path}>
          {(account, saveProfile, logout) => <App key={account.id} account={account} saveProfile={saveProfile} logout={logout}
            initialScope={readCurriculumQuery(params)}
            initialDocumentType={initialDocumentType}
            initialTool={tool && Object.hasOwn(cards, tool) ? tool as Shortcut : undefined}
            initialView={params.get("view")&&Object.hasOwn(destinations,params.get("view")!)?params.get("view") as Destination:"home"} />}
        </AuthGate>
      </ErrorBoundary>
    )));
}
