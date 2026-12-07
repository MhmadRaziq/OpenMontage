import { Icon } from "../../../icons";
import { PageHeader } from "../page-header/PageHeader";
import { Card } from "../card/Card";
import { ListRow } from "../listrow/ListRow";
import { EmptyState } from "../empty-state/EmptyState";
import { Button } from "../button/Button";
import { ProgressLinear } from "../progress/Progress";

export type DashboardView = "default" | "no-recent" | "no-books";

export interface DashboardProps {
  recentArtifacts?: any[];
  currentBook?: { title: string; lesson?: string; unit?: string };
  trialRemaining?: number;
  onCreateWorksheet?: () => void;
  onCreateExam?: () => void;
  onViewBooks?: () => void;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function Dashboard({
  recentArtifacts,
  currentBook,
  trialRemaining,
  onCreateWorksheet,
  onCreateExam,
  onViewBooks,
  "aria-label": ariaLabel,
  "data-testid": testId,
  className,
}: DashboardProps) {
  const hasRecent = recentArtifacts && recentArtifacts.length > 0;
  const hasBook = currentBook ? true : false;

  return (
    <section className={`dashboard dashboard-default ${className || ""}`} aria-label={ariaLabel} data-testid={testId}>
      <PageHeader
        title="أهلاً بك"
        description="ابدأ من آخر درس أو أنشئ materiale جديدة لطلابك."
        icon={<Icon name="home" className="mr-2" />}
        variant="default"
      />

      {/* Continue Working Card */}
      <Card className="dashboard-card continue-card">
        <div className="continue-card-header">
          <h3 className="continue-card-title">متابعة آخر عمل</h3>
          <span className="continue-card-status">{hasRecent ? "أنشط reciente" : "لا توجد أعمال حديثة"}</span>
        </div>
        {hasRecent ? (
          recentArtifacts.map((artifact) => (
            <ListRow
              key={artifact.id}
              icon={<Icon name="worksheet" className="w-3 h-3" />}
              title={artifact.title || "ورقة عمل"}
              meta={`${artifact.subject || ""} · ${artifact.grade || ""}`}
              status={artifact.status || "جari"}
            />
          ))
        ) : (
          <EmptyState
            title="لا توجد أعمال حديثة بعد"
            description="ابدأ بإنشاء أول ورقة عمل أو اختبار."
            cta={<Button variant="primary" size="sm" onClick={onCreateWorksheet}>إنشاؤها ورقة عمل</Button>}
          />
        )}
      </Card>

      {/* Quick Actions Grid */}
      <Card className="dashboard-card actions-card">
        <h3 className="card-title">الإجراءات السريعة</h3>
        <div className="actions-grid">
          {onCreateWorksheet && (
            <Button
              variant="primary"
              size="sm"
              onClick={onCreateWorksheet}
              className="action-btn primary"
            >
              إنش ورقة عمل
            </Button>
          )}
          {onCreateExam && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onCreateExam}
              className="action-btn secondary"
            >
              إنش اختبار
            </Button>
          )}
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => {}}
            className="action-btn tertiary"
          >
            تحضير درس
          </Button>
          {onViewBooks && (
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => {}}
              className="action-btn tertiary"
            >
              كتبي
            </Button>
          )}
        </div>
      </Card>

      {/* Recent Activity */}
      <Card className="dashboard-card recent-card">
        <h3 className="card-title">آخر الأنشطة</h3>
        <div className="recent-list">
          {recentArtifacts?.map((artifact) => (
            <ListRow
              key={artifact.id}
              icon={<Icon name="clock" className="w-3 h-3" />}
              title={artifact.title || "نشاط"}
              meta={`${artifact.subject || ""} · ${artifact.grade || ""}`}
              status={artifact.status || "جari"}
            />
          )) || (
            <p className="no-activity">لا توجد أنشطة حديثة</p>
          )}
        </div>
      </Card>

      {/* Books Context */}
      {hasBook ? (
        <Card className="dashboard-card books-card">
          <h3 className="card-title">كتبي</h3>
          <div className="books-info">
            <span>{currentBook?.title || "كتبي"}</span>
            {currentBook?.lesson && (
              <span className="books-lesson">وحدة: {currentBook?.lesson}</span>
            )}
            {currentBook?.unit && (
              <span className="books-unit">الفصل: {currentBook?.unit}</span>
            )}
            <Button
              variant="tertiary"
              size="sm"
              onClick={() => {}}
              className="books-continue"
            >
              واصل التعلم
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="dashboard-card books-card">
          <h3 className="card-title">كتبي</h3>
          <EmptyState
            title="لا توجد كتب بعد"
            description="بدأت رحلتك مع منصة المعلم. أضف كتبك المعتمدة للبدء."
            cta={<Button variant="primary" size="sm" onClick={onViewBooks}>عرض الكتب</Button>}
          />
        </Card>
      )}

      {/* Trial Allowance - compact, no global banner */}
      {trialRemaining !== undefined && (
        <div className="dashboard-trial">
          <span className="trial-label">الخطة التجريبية</span>
          <ProgressLinear
            value={trialRemaining}
            size="sm"
            variant="warning"
            className="trial-progress"
          />
          <span className="trial-remaining">{trialRemaining} عملية متبقية</span>
        </div>
      )}
    </section>
  );
}
