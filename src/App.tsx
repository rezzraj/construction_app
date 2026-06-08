import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";

type ProjectStatus = "Active" | "Planned" | "On hold" | "Complete";
type PaymentMethod = "Cash" | "UPI" | "Bank transfer" | "Cheque" | "Other";
type AppPage = "overview" | "payments" | "materials" | "calculations" | "cash" | "history";

type Material = {
  id: string;
  name: string;
  weight: number;
  unit: string;
  notes: string;
};

type CalculationMatrix = {
  id: string;
  title: string;
  rateLabel: string;
  rate: number;
  multiplierLabel: string;
  multiplier: number;
  notes: string;
};

type Payment = {
  id: string;
  amount: number;
  date: string;
  method: PaymentMethod;
  note: string;
};

type Project = {
  id: string;
  name: string;
  contractorName: string;
  contractorWork: string;
  contractorPhone: string;
  estimateKnown: boolean;
  estimate: number;
  progress: number;
  status: ProjectStatus;
  startDate: string;
  targetDate: string;
  notes: string;
  materials: Material[];
  calculations: CalculationMatrix[];
  payments: Payment[];
  createdAt: string;
  updatedAt: string;
};

const STORAGE_KEY = "home-construction-tracker:v1";
const STATUSES: ProjectStatus[] = ["Active", "Planned", "On hold", "Complete"];
const PAYMENT_METHODS: PaymentMethod[] = ["Cash", "UPI", "Bank transfer", "Cheque", "Other"];
const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10];
const APP_PAGES: Array<{ id: AppPage; label: string; detail: string; needsProject: boolean }> = [
  { id: "overview", label: "Overview", detail: "Project and contractor", needsProject: true },
  { id: "payments", label: "Payments", detail: "Advance and paid money", needsProject: true },
  { id: "materials", label: "Materials", detail: "Weight tracking", needsProject: true },
  { id: "calculations", label: "Calculations", detail: "Rates x values", needsProject: true },
  { id: "cash", label: "Cash", detail: "Note calculator", needsProject: false },
  { id: "history", label: "History", detail: "Saved memory", needsProject: true },
];
const CALCULATION_PRESETS: Array<
  Pick<CalculationMatrix, "title" | "rateLabel" | "multiplierLabel" | "notes">
> = [
  {
    title: "Iron billing",
    rateLabel: "Rate per kg",
    multiplierLabel: "Total kg",
    notes: "Use for iron/steel rate x total weight.",
  },
  {
    title: "Labour billing",
    rateLabel: "Rate per day",
    multiplierLabel: "Days worked",
    notes: "Use for labour rate x number of days.",
  },
  {
    title: "Tile or stone area",
    rateLabel: "Rate per sq ft",
    multiplierLabel: "Area sq ft",
    notes: "Use for area-based finishing work.",
  },
  {
    title: "Cement bags",
    rateLabel: "Rate per bag",
    multiplierLabel: "Number of bags",
    notes: "Use for bag-based material billing.",
  },
];

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2,
});

function newId() {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toNumber(value: string | number | null | undefined) {
  const numericValue = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numericValue) ? numericValue : 0;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function clampProgress(value: string | number | null | undefined) {
  return Math.round(clamp(toNumber(value), 0, 100));
}

function today() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function formatCurrency(value: number) {
  return currencyFormatter.format(Math.round(toNumber(value)));
}

function formatNumber(value: number) {
  return numberFormatter.format(toNumber(value));
}

function formatDateTime(value: string) {
  if (!value) {
    return "Not saved yet";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Not saved yet";
  }

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function createProject(): Project {
  const timestamp = new Date().toISOString();

  return {
    id: newId(),
    name: "New construction project",
    contractorName: "",
    contractorWork: "",
    contractorPhone: "",
    estimateKnown: false,
    estimate: 0,
    progress: 0,
    status: "Active",
    startDate: today(),
    targetDate: "",
    notes: "",
    materials: [],
    calculations: [],
    payments: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function createMaterial(): Material {
  return {
    id: newId(),
    name: "",
    weight: 0,
    unit: "kg",
    notes: "",
  };
}

function createCalculation(
  preset?: Partial<Pick<CalculationMatrix, "title" | "rateLabel" | "multiplierLabel" | "notes">>,
): CalculationMatrix {
  return {
    id: newId(),
    title: preset?.title ?? "Iron rate calculation",
    rateLabel: preset?.rateLabel ?? "Rate per kg",
    rate: 0,
    multiplierLabel: preset?.multiplierLabel ?? "Weight in kg",
    multiplier: 0,
    notes: preset?.notes ?? "",
  };
}

function createPayment(): Payment {
  return {
    id: newId(),
    amount: 0,
    date: today(),
    method: "Cash",
    note: "",
  };
}

function cleanText(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function hydrateProject(rawProject: Partial<Project>): Project {
  const materials = Array.isArray(rawProject.materials) ? rawProject.materials : [];
  const calculations = Array.isArray(rawProject.calculations) ? rawProject.calculations : [];
  const payments = Array.isArray(rawProject.payments) ? rawProject.payments : [];
  const estimate = toNumber(rawProject.estimate);
  const status = STATUSES.includes(rawProject.status as ProjectStatus)
    ? (rawProject.status as ProjectStatus)
    : "Active";

  return {
    id: cleanText(rawProject.id, newId()),
    name: cleanText(rawProject.name, "Untitled project"),
    contractorName: cleanText(rawProject.contractorName),
    contractorWork: cleanText(rawProject.contractorWork),
    contractorPhone: cleanText(rawProject.contractorPhone),
    estimateKnown: typeof rawProject.estimateKnown === "boolean" ? rawProject.estimateKnown : estimate > 0,
    estimate,
    progress: clampProgress(rawProject.progress),
    status,
    startDate: cleanText(rawProject.startDate),
    targetDate: cleanText(rawProject.targetDate),
    notes: cleanText(rawProject.notes),
    materials: materials.map((material) => ({
      id: cleanText(material.id, newId()),
      name: cleanText(material.name),
      weight: toNumber(material.weight),
      unit: cleanText(material.unit, "kg"),
      notes: cleanText(material.notes),
    })),
    calculations: calculations.map((calculation) => ({
      id: cleanText(calculation.id, newId()),
      title: cleanText(calculation.title, "Custom calculation"),
      rateLabel: cleanText(calculation.rateLabel, "Rate"),
      rate: toNumber(calculation.rate),
      multiplierLabel: cleanText(calculation.multiplierLabel, "Multiplier"),
      multiplier: toNumber(calculation.multiplier),
      notes: cleanText(calculation.notes),
    })),
    payments: payments.map((payment) => ({
      id: cleanText(payment.id, newId()),
      amount: toNumber(payment.amount),
      date: cleanText(payment.date, today()),
      method: PAYMENT_METHODS.includes(payment.method as PaymentMethod)
        ? (payment.method as PaymentMethod)
        : "Cash",
      note: cleanText(payment.note),
    })),
    createdAt: cleanText(rawProject.createdAt, cleanText(rawProject.updatedAt, new Date().toISOString())),
    updatedAt: cleanText(rawProject.updatedAt, new Date().toISOString()),
  };
}

function loadProjects() {
  try {
    const rawData = localStorage.getItem(STORAGE_KEY);
    if (!rawData) {
      return [];
    }

    const parsedData = JSON.parse(rawData) as unknown;
    if (!Array.isArray(parsedData)) {
      return [];
    }

    return parsedData.map((project) => hydrateProject(project as Partial<Project>));
  } catch {
    return [];
  }
}

function totalPaid(project: Project) {
  return project.payments.reduce((sum, payment) => sum + toNumber(payment.amount), 0);
}

function totalCalculationValue(project: Project) {
  return project.calculations.reduce(
    (sum, calculation) => sum + toNumber(calculation.rate) * toNumber(calculation.multiplier),
    0,
  );
}

function materialSummary(materials: Material[]) {
  const groupedWeights = materials.reduce<Record<string, number>>((summary, material) => {
    const unit = material.unit.trim() || "unit";
    summary[unit] = (summary[unit] ?? 0) + toNumber(material.weight);
    return summary;
  }, {});

  const entries = Object.entries(groupedWeights).filter(([, weight]) => weight > 0);
  if (!entries.length) {
    return "No material weight added";
  }

  return entries.map(([unit, weight]) => `${formatNumber(weight)} ${unit}`).join(", ");
}

function computeCashBreakdown(amount: number, selectedDenominations: number[]) {
  let remainingAmount = Math.max(0, Math.floor(toNumber(amount)));
  const sortedDenominations = [...selectedDenominations].sort((a, b) => b - a);

  const rows = sortedDenominations.map((denomination) => {
    const notes = Math.floor(remainingAmount / denomination);
    remainingAmount -= notes * denomination;
    return {
      denomination,
      notes,
      value: notes * denomination,
    };
  });

  return {
    rows,
    remainingAmount,
    totalNotes: rows.reduce((sum, row) => sum + row.notes, 0),
  };
}

function computeSingleDenominationOptions(amount: number, selectedDenominations: number[]) {
  const safeAmount = Math.max(0, Math.floor(toNumber(amount)));

  return [...selectedDenominations].sort((a, b) => b - a).map((denomination) => {
    const notes = Math.floor(safeAmount / denomination);
    const remainingAmount = safeAmount - notes * denomination;

    return {
      denomination,
      notes,
      remainingAmount,
      value: notes * denomination,
    };
  });
}

function App() {
  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState("");
  const [activePage, setActivePage] = useState<AppPage>("overview");
  const [cashAmount, setCashAmount] = useState(20000);
  const [selectedDenominations, setSelectedDenominations] = useState<number[]>([500, 100]);
  const [lastSavedAt, setLastSavedAt] = useState("");
  const [storageError, setStorageError] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);

  const activeProject = projects.find((project) => project.id === activeProjectId) ?? projects[0];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
      setLastSavedAt(new Date().toISOString());
      setStorageError("");
    } catch {
      setStorageError("Browser storage is blocked or full. Export a backup before closing.");
    }
  }, [projects]);

  useEffect(() => {
    if (!projects.length) {
      setActiveProjectId("");
      return;
    }

    if (!projects.some((project) => project.id === activeProjectId)) {
      setActiveProjectId(projects[0].id);
    }
  }, [activeProjectId, projects]);

  const summary = useMemo(() => {
    const knownProjects = projects.filter((project) => project.estimateKnown);
    const estimate = knownProjects.reduce((sum, project) => sum + toNumber(project.estimate), 0);
    const knownPaid = knownProjects.reduce((sum, project) => sum + totalPaid(project), 0);
    const paid = projects.reduce((sum, project) => sum + totalPaid(project), 0);

    return {
      estimate,
      paid,
      knownPaid,
      balance: estimate - knownPaid,
      activeCount: projects.filter((project) => project.status === "Active").length,
      knownEstimateCount: knownProjects.length,
      unknownEstimateCount: projects.length - knownProjects.length,
    };
  }, [projects]);

  const cashBreakdown = useMemo(
    () => computeCashBreakdown(cashAmount, selectedDenominations),
    [cashAmount, selectedDenominations],
  );
  const singleDenominationOptions = useMemo(
    () => computeSingleDenominationOptions(cashAmount, selectedDenominations),
    [cashAmount, selectedDenominations],
  );

  function touch(project: Project): Project {
    return {
      ...project,
      updatedAt: new Date().toISOString(),
    };
  }

  function updateProject(projectId: string, patch: Partial<Project>) {
    setProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === projectId
          ? touch({
              ...project,
              ...patch,
            })
          : project,
      ),
    );
  }

  function addProject() {
    const project = createProject();
    setProjects((currentProjects) => [project, ...currentProjects]);
    setActiveProjectId(project.id);
    setActivePage("overview");
  }

  function deleteProject(projectId: string) {
    const project = projects.find((item) => item.id === projectId);
    if (!project || !confirm(`Delete "${project.name}" and all its saved details?`)) {
      return;
    }

    setProjects((currentProjects) => currentProjects.filter((item) => item.id !== projectId));
  }

  function updateMaterial(projectId: string, materialId: string, patch: Partial<Material>) {
    setProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === projectId
          ? touch({
              ...project,
              materials: project.materials.map((material) =>
                material.id === materialId ? { ...material, ...patch } : material,
              ),
            })
          : project,
      ),
    );
  }

  function addMaterial(projectId: string) {
    const material = createMaterial();
    const project = projects.find((item) => item.id === projectId);
    if (!project) {
      return;
    }

    updateProject(projectId, {
      materials: [...project.materials, material],
    });
  }

  function deleteMaterial(projectId: string, materialId: string) {
    const project = projects.find((item) => item.id === projectId);
    if (!project) {
      return;
    }

    updateProject(projectId, {
      materials: project.materials.filter((material) => material.id !== materialId),
    });
  }

  function updateCalculation(
    projectId: string,
    calculationId: string,
    patch: Partial<CalculationMatrix>,
  ) {
    setProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === projectId
          ? touch({
              ...project,
              calculations: project.calculations.map((calculation) =>
                calculation.id === calculationId ? { ...calculation, ...patch } : calculation,
              ),
            })
          : project,
      ),
    );
  }

  function addCalculation(
    projectId: string,
    preset?: Partial<Pick<CalculationMatrix, "title" | "rateLabel" | "multiplierLabel" | "notes">>,
  ) {
    const calculation = createCalculation(preset);
    const project = projects.find((item) => item.id === projectId);
    if (!project) {
      return;
    }

    updateProject(projectId, {
      calculations: [...project.calculations, calculation],
    });
  }

  function deleteCalculation(projectId: string, calculationId: string) {
    const project = projects.find((item) => item.id === projectId);
    if (!project) {
      return;
    }

    updateProject(projectId, {
      calculations: project.calculations.filter((calculation) => calculation.id !== calculationId),
    });
  }

  function updatePayment(projectId: string, paymentId: string, patch: Partial<Payment>) {
    setProjects((currentProjects) =>
      currentProjects.map((project) =>
        project.id === projectId
          ? touch({
              ...project,
              payments: project.payments.map((payment) =>
                payment.id === paymentId ? { ...payment, ...patch } : payment,
              ),
            })
          : project,
      ),
    );
  }

  function addPayment(projectId: string) {
    const payment = createPayment();
    const project = projects.find((item) => item.id === projectId);
    if (!project) {
      return;
    }

    updateProject(projectId, {
      payments: [...project.payments, payment],
    });
  }

  function deletePayment(projectId: string, paymentId: string) {
    const project = projects.find((item) => item.id === projectId);
    if (!project) {
      return;
    }

    updateProject(projectId, {
      payments: project.payments.filter((payment) => payment.id !== paymentId),
    });
  }

  function toggleDenomination(denomination: number) {
    setSelectedDenominations((currentDenominations) => {
      if (currentDenominations.includes(denomination)) {
        return currentDenominations.filter((item) => item !== denomination);
      }

      return [...currentDenominations, denomination].sort((a, b) => b - a);
    });
  }

  function exportBackup() {
    const backup = JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        projects,
      },
      null,
      2,
    );
    const blob = new Blob([backup], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `construction-tracker-backup-${today()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsedData = JSON.parse(String(reader.result)) as unknown;
        const importedProjects = Array.isArray(parsedData)
          ? parsedData
          : typeof parsedData === "object" && parsedData !== null && "projects" in parsedData
            ? (parsedData as { projects?: unknown }).projects
            : null;

        if (!Array.isArray(importedProjects)) {
          throw new Error("Backup file must contain a project list.");
        }

        const hydratedProjects = importedProjects.map((project) =>
          hydrateProject(project as Partial<Project>),
        );
        setProjects(hydratedProjects);
        setActiveProjectId(hydratedProjects[0]?.id ?? "");
      } catch {
        alert("This backup file could not be imported. Please choose a valid JSON backup.");
      } finally {
        event.target.value = "";
      }
    };
    reader.readAsText(file);
  }

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Home construction control room</p>
          <h1>Track home construction work.</h1>
          <p className="hero-copy">
            Keep every railing, wall, plate, repair, and finish item in one place with automatic
            payment tracking, optional estimate-based balances, and saved project history.
          </p>
        </div>

        <div className="hero-actions">
          <button className="primary-button" type="button" onClick={addProject}>
            Add project
          </button>
          <button className="ghost-button" type="button" onClick={exportBackup}>
            Export backup
          </button>
          <button className="ghost-button" type="button" onClick={() => importInputRef.current?.click()}>
            Import backup
          </button>
          <input
            ref={importInputRef}
            className="hidden-file-input"
            type="file"
            accept="application/json"
            onChange={importBackup}
          />
          <p className={`save-status ${storageError ? "error" : ""}`}>
            {storageError || `Saved locally${lastSavedAt ? ` at ${formatDateTime(lastSavedAt)}` : ""}`}
          </p>
        </div>
      </section>

      <section className="summary-grid" aria-label="Construction summary">
        <MetricCard label="Projects" value={String(projects.length)} detail={`${summary.activeCount} active`} />
        <MetricCard
          label="Known approx total"
          value={formatCurrency(summary.estimate)}
          detail={`${summary.knownEstimateCount} known, ${summary.unknownEstimateCount} unknown`}
        />
        <MetricCard label="Already paid" value={formatCurrency(summary.paid)} detail="Payment log total" />
        <MetricCard
          label="Known left to pay"
          value={formatCurrency(summary.balance)}
          detail={summary.balance < 0 ? "Overpaid on known totals" : "Known projects only"}
          tone={summary.balance < 0 ? "positive" : "warning"}
        />
      </section>

      <section className="workspace">
        <aside className="project-sidebar" aria-label="Project list">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Projects</p>
              <h2>Work list</h2>
            </div>
            <button className="compact-button" type="button" onClick={addProject}>
              Add
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="empty-card">
              <p>No projects yet.</p>
              <button className="primary-button" type="button" onClick={addProject}>
                Create first project
              </button>
            </div>
          ) : (
            <div className="project-list">
              {projects.map((project) => {
                const paid = totalPaid(project);
                const balance = project.estimateKnown ? toNumber(project.estimate) - paid : 0;
                const isActive = activeProject?.id === project.id;

                return (
                  <button
                    className={`project-card ${isActive ? "selected" : ""}`}
                    type="button"
                    key={project.id}
                    onClick={() => setActiveProjectId(project.id)}
                  >
                    <span className={`status-pill ${project.status.toLowerCase().replace(/\s+/g, "-")}`}>
                      {project.status}
                    </span>
                    <strong>{project.name || "Untitled project"}</strong>
                    <span>{project.contractorName || "No contractor added"}</span>
                    <span>{project.progress}% complete</span>
                    <span className="project-balance">
                      {project.estimateKnown
                        ? `${formatCurrency(balance)} left`
                        : `${formatCurrency(paid)} paid, total unknown`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <PageNavigation
            activePage={activePage}
            hasProject={Boolean(activeProject)}
            onChangePage={setActivePage}
          />
        </aside>

        <section className="detail-panel">
          {activePage === "cash" ? (
            <CashCalculator
              cashAmount={cashAmount}
              cashBreakdown={cashBreakdown}
              selectedDenominations={selectedDenominations}
              singleDenominationOptions={singleDenominationOptions}
              onCashAmountChange={setCashAmount}
              onToggleDenomination={toggleDenomination}
            />
          ) : !activeProject ? (
            <div className="empty-detail">
              <p>Add a project to start tracking the construction work at your home.</p>
            </div>
          ) : (
            <ProjectDetail
              activePage={activePage}
              project={activeProject}
              onUpdateProject={updateProject}
              onDeleteProject={deleteProject}
              onAddMaterial={addMaterial}
              onUpdateMaterial={updateMaterial}
              onDeleteMaterial={deleteMaterial}
              onAddCalculation={addCalculation}
              onUpdateCalculation={updateCalculation}
              onDeleteCalculation={deleteCalculation}
              onAddPayment={addPayment}
              onUpdatePayment={updatePayment}
              onDeletePayment={deletePayment}
            />
          )}
        </section>
      </section>
    </main>
  );
}

function MetricCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  tone?: "positive" | "warning";
}) {
  return (
    <article className={`metric-card ${tone ?? ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function PageNavigation({
  activePage,
  hasProject,
  onChangePage,
}: {
  activePage: AppPage;
  hasProject: boolean;
  onChangePage: (page: AppPage) => void;
}) {
  return (
    <nav className="page-navigation" aria-label="Tracker pages">
      {APP_PAGES.map((page) => {
        const isDisabled = page.needsProject && !hasProject;

        return (
          <button
            className={activePage === page.id ? "selected" : ""}
            type="button"
            key={page.id}
            disabled={isDisabled}
            onClick={() => onChangePage(page.id)}
          >
            <span>{page.label}</span>
            <small>{isDisabled ? "Add project first" : page.detail}</small>
          </button>
        );
      })}
    </nav>
  );
}

function CashCalculator({
  cashAmount,
  selectedDenominations,
  cashBreakdown,
  singleDenominationOptions,
  onCashAmountChange,
  onToggleDenomination,
}: {
  cashAmount: number;
  selectedDenominations: number[];
  cashBreakdown: ReturnType<typeof computeCashBreakdown>;
  singleDenominationOptions: ReturnType<typeof computeSingleDenominationOptions>;
  onCashAmountChange: (amount: number) => void;
  onToggleDenomination: (denomination: number) => void;
}) {
  return (
    <section className="cash-calculator page-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Cash calculator</p>
          <h2>Find note count for a payment</h2>
        </div>
        <label className="amount-field">
          Amount to pay
          <input
            type="number"
            min="0"
            value={cashAmount || ""}
            onChange={(event) => onCashAmountChange(toNumber(event.target.value))}
            placeholder="20000"
          />
        </label>
      </div>

      <div className="denomination-grid">
        {DENOMINATIONS.map((denomination) => (
          <label
            className={`denomination-chip ${
              selectedDenominations.includes(denomination) ? "checked" : ""
            }`}
            key={denomination}
          >
            <input
              type="checkbox"
              checked={selectedDenominations.includes(denomination)}
              onChange={() => onToggleDenomination(denomination)}
            />
            {formatCurrency(denomination)}
          </label>
        ))}
      </div>

      {selectedDenominations.length === 0 ? (
        <p className="inline-warning">Select at least one note denomination.</p>
      ) : (
        <>
          <div className="cash-mode-heading">
            <span>Mixed split</span>
            <small>Uses the highest selected notes first.</small>
          </div>
          <div className="cash-result-grid">
            {cashBreakdown.rows.map((row) => (
              <div className="cash-result-card" key={row.denomination}>
                <span>{formatCurrency(row.denomination)} notes</span>
                <strong>{row.notes}</strong>
                <small>{formatCurrency(row.value)}</small>
              </div>
            ))}
            <div className="cash-result-card total">
              <span>Total notes</span>
              <strong>{cashBreakdown.totalNotes}</strong>
              <small>
                {cashBreakdown.remainingAmount > 0
                  ? `${formatCurrency(cashBreakdown.remainingAmount)} cannot be split`
                  : "Exact with selected notes"}
              </small>
            </div>
          </div>
          <div className="cash-mode-heading">
            <span>Single denomination comparison</span>
            <small>Use this when you want only one note type.</small>
          </div>
          <div className="cash-comparison-grid">
            {singleDenominationOptions.map((option) => (
              <div className="cash-result-card compact" key={option.denomination}>
                <span>Only {formatCurrency(option.denomination)}</span>
                <strong>{option.notes}</strong>
                <small>
                  {option.remainingAmount > 0
                    ? `${formatCurrency(option.remainingAmount)} left`
                    : "Exact payment"}
                </small>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ProjectDetail({
  activePage,
  project,
  onUpdateProject,
  onDeleteProject,
  onAddMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
  onAddCalculation,
  onUpdateCalculation,
  onDeleteCalculation,
  onAddPayment,
  onUpdatePayment,
  onDeletePayment,
}: {
  activePage: AppPage;
  project: Project;
  onUpdateProject: (projectId: string, patch: Partial<Project>) => void;
  onDeleteProject: (projectId: string) => void;
  onAddMaterial: (projectId: string) => void;
  onUpdateMaterial: (projectId: string, materialId: string, patch: Partial<Material>) => void;
  onDeleteMaterial: (projectId: string, materialId: string) => void;
  onAddCalculation: (
    projectId: string,
    preset?: Partial<Pick<CalculationMatrix, "title" | "rateLabel" | "multiplierLabel" | "notes">>,
  ) => void;
  onUpdateCalculation: (
    projectId: string,
    calculationId: string,
    patch: Partial<CalculationMatrix>,
  ) => void;
  onDeleteCalculation: (projectId: string, calculationId: string) => void;
  onAddPayment: (projectId: string) => void;
  onUpdatePayment: (projectId: string, paymentId: string, patch: Partial<Payment>) => void;
  onDeletePayment: (projectId: string, paymentId: string) => void;
}) {
  const paid = totalPaid(project);
  const balance = project.estimateKnown ? toNumber(project.estimate) - paid : 0;
  const calculationTotal = totalCalculationValue(project);
  const latestPayment = [...project.payments].sort((a, b) => b.date.localeCompare(a.date))[0];

  return (
    <div className="project-detail">
      <div className="detail-header">
        <div className="title-fields">
          <label>
            Project name
            <input
              type="text"
              value={project.name}
              onChange={(event) => onUpdateProject(project.id, { name: event.target.value })}
              placeholder="Railing, front wall, name plate"
            />
          </label>
          <label>
            Status
            <select
              value={project.status}
              onChange={(event) =>
                onUpdateProject(project.id, { status: event.target.value as ProjectStatus })
              }
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="danger-button" type="button" onClick={() => onDeleteProject(project.id)}>
          Delete project
        </button>
      </div>

      {activePage === "overview" && (
        <>
      <div className="form-grid">
        <div className="budget-mode-card">
          <div>
            <span>Budget setup</span>
            <strong>Do you know the approx total amount?</strong>
            <small>
              Choose unknown if you only paid an advance and want to add the final total later.
            </small>
          </div>
          <div className="budget-toggle">
            <button
              className={project.estimateKnown ? "selected" : ""}
              type="button"
              onClick={() => onUpdateProject(project.id, { estimateKnown: true })}
            >
              I know total
            </button>
            <button
              className={!project.estimateKnown ? "selected" : ""}
              type="button"
              onClick={() => onUpdateProject(project.id, { estimateKnown: false })}
            >
              Don't know yet
            </button>
          </div>
        </div>
        {project.estimateKnown ? (
          <label>
            Approx total amount
            <input
              type="number"
              min="0"
              value={project.estimate || ""}
              onChange={(event) => onUpdateProject(project.id, { estimate: toNumber(event.target.value) })}
              placeholder="Add approx total anytime"
            />
          </label>
        ) : (
          <div className="unknown-total-card">
            <span>Approx total is optional</span>
            <strong>{formatCurrency(paid)} paid so far</strong>
            <small>Add advance payment below now. Turn on "I know total" whenever you get the estimate.</small>
          </div>
        )}
        <label>
          Contractor name
          <input
            type="text"
            value={project.contractorName}
            onChange={(event) => onUpdateProject(project.id, { contractorName: event.target.value })}
            placeholder="Who you hired"
          />
        </label>
        <label>
          Contractor work
          <input
            type="text"
            value={project.contractorWork}
            onChange={(event) => onUpdateProject(project.id, { contractorWork: event.target.value })}
            placeholder="What this contractor is doing"
          />
        </label>
        <label>
          Contractor phone
          <input
            type="tel"
            value={project.contractorPhone}
            onChange={(event) => onUpdateProject(project.id, { contractorPhone: event.target.value })}
            placeholder="Phone number"
          />
        </label>
        <label>
          Start date
          <input
            type="date"
            value={project.startDate}
            onChange={(event) => onUpdateProject(project.id, { startDate: event.target.value })}
          />
        </label>
        <label>
          Target date
          <input
            type="date"
            value={project.targetDate}
            onChange={(event) => onUpdateProject(project.id, { targetDate: event.target.value })}
          />
        </label>
        <label className="range-field">
          Progress
          <input
            type="range"
            min="0"
            max="100"
            value={project.progress}
            onChange={(event) =>
              onUpdateProject(project.id, { progress: clampProgress(event.target.value) })
            }
          />
          <span>{project.progress}% complete</span>
        </label>
        <label>
          Notes
          <input
            type="text"
            value={project.notes}
            onChange={(event) => onUpdateProject(project.id, { notes: event.target.value })}
            placeholder="Measurements, site notes, delivery details"
          />
        </label>
      </div>

      <div className="finance-strip">
        <MetricCard
          label="Project total"
          value={project.estimateKnown ? formatCurrency(project.estimate) : "Unknown"}
          detail={project.estimateKnown ? "Approx amount" : "Can be added later"}
        />
        <MetricCard label="Progress" value={`${project.progress}%`} detail={project.status} />
        <MetricCard label="Already paid" value={formatCurrency(paid)} detail={`${project.payments.length} payments`} />
        <MetricCard
          label={
            !project.estimateKnown ? "Balance" : balance < 0 ? "Overpaid" : "Left to pay"
          }
          value={
            !project.estimateKnown ? "Waiting total" : formatCurrency(Math.abs(balance))
          }
          detail={
            !project.estimateKnown
              ? "Payments still tracked"
              : balance < 0
                ? "Paid above estimate"
                : "Pending balance"
          }
          tone={project.estimateKnown && balance < 0 ? "positive" : "warning"}
        />
        <MetricCard
          label="Calculation total"
          value={formatCurrency(calculationTotal)}
          detail={`${project.calculations.length} custom matrices`}
        />
      </div>
        </>
      )}

      {activePage === "payments" && (
      <EditableSection
        title="Payments"
        eyebrow="Money history"
        actionLabel="Add payment / advance"
        onAction={() => onAddPayment(project.id)}
      >
        {project.payments.length === 0 ? (
          <p className="section-empty">
            No payment entries yet. If you already gave an advance, add it as the first payment here.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Note</th>
                  <th aria-label="Payment actions" />
                </tr>
              </thead>
              <tbody>
                {project.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td data-label="Date">
                      <input
                        type="date"
                        value={payment.date}
                        onChange={(event) =>
                          onUpdatePayment(project.id, payment.id, { date: event.target.value })
                        }
                      />
                    </td>
                    <td data-label="Amount">
                      <input
                        type="number"
                        min="0"
                        value={payment.amount || ""}
                        onChange={(event) =>
                          onUpdatePayment(project.id, payment.id, {
                            amount: toNumber(event.target.value),
                          })
                        }
                        placeholder="0"
                      />
                    </td>
                    <td data-label="Method">
                      <select
                        value={payment.method}
                        onChange={(event) =>
                          onUpdatePayment(project.id, payment.id, {
                            method: event.target.value as PaymentMethod,
                          })
                        }
                      >
                        {PAYMENT_METHODS.map((method) => (
                          <option key={method} value={method}>
                            {method}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Note">
                      <input
                        type="text"
                        value={payment.note}
                        onChange={(event) =>
                          onUpdatePayment(project.id, payment.id, { note: event.target.value })
                        }
                        placeholder="Advance, labour, material"
                      />
                    </td>
                    <td data-label="Action">
                      <button
                        className="row-button"
                        type="button"
                        onClick={() => onDeletePayment(project.id, payment.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </EditableSection>
      )}

      {activePage === "materials" && (
      <EditableSection
        title="Materials"
        eyebrow="Weight tracking"
        actionLabel="Add material"
        onAction={() => onAddMaterial(project.id)}
      >
        <div className="section-total">
          <span>Total weight</span>
          <strong>{materialSummary(project.materials)}</strong>
        </div>
        {project.materials.length === 0 ? (
          <p className="section-empty">No materials yet. Add iron, cement, stone, wood, or any custom material.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Weight</th>
                  <th>Unit</th>
                  <th>Notes</th>
                  <th aria-label="Material actions" />
                </tr>
              </thead>
              <tbody>
                {project.materials.map((material) => (
                  <tr key={material.id}>
                    <td data-label="Material">
                      <input
                        type="text"
                        value={material.name}
                        onChange={(event) =>
                          onUpdateMaterial(project.id, material.id, { name: event.target.value })
                        }
                        placeholder="Iron rods"
                      />
                    </td>
                    <td data-label="Weight">
                      <input
                        type="number"
                        min="0"
                        value={material.weight || ""}
                        onChange={(event) =>
                          onUpdateMaterial(project.id, material.id, {
                            weight: toNumber(event.target.value),
                          })
                        }
                        placeholder="0"
                      />
                    </td>
                    <td data-label="Unit">
                      <input
                        type="text"
                        value={material.unit}
                        onChange={(event) =>
                          onUpdateMaterial(project.id, material.id, { unit: event.target.value })
                        }
                        placeholder="kg"
                      />
                    </td>
                    <td data-label="Notes">
                      <input
                        type="text"
                        value={material.notes}
                        onChange={(event) =>
                          onUpdateMaterial(project.id, material.id, { notes: event.target.value })
                        }
                        placeholder="Supplier, size, batch"
                      />
                    </td>
                    <td data-label="Action">
                      <button
                        className="row-button"
                        type="button"
                        onClick={() => onDeleteMaterial(project.id, material.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </EditableSection>
      )}

      {activePage === "calculations" && (
      <EditableSection
        title="Custom calculation matrices"
        eyebrow="Rates x values"
        actionLabel="Add calculation"
        onAction={() => onAddCalculation(project.id)}
      >
        <div className="preset-row" aria-label="Calculation presets">
          {CALCULATION_PRESETS.map((preset) => (
            <button
              className="preset-button"
              type="button"
              key={preset.title}
              onClick={() => onAddCalculation(project.id, preset)}
            >
              {preset.title}
            </button>
          ))}
        </div>
        {project.calculations.length === 0 ? (
          <p className="section-empty">
            Add reusable calculations like iron rate x weight, labour rate x days, or tile rate x area.
          </p>
        ) : (
          <div className="calculation-grid">
            {project.calculations.map((calculation) => {
              const result = toNumber(calculation.rate) * toNumber(calculation.multiplier);

              return (
                <article className="calculation-card" key={calculation.id}>
                  <div className="calculation-card-header">
                    <input
                      type="text"
                      value={calculation.title}
                      onChange={(event) =>
                        onUpdateCalculation(project.id, calculation.id, {
                          title: event.target.value,
                        })
                      }
                      placeholder="Iron rate calculation"
                    />
                    <button
                      className="row-button"
                      type="button"
                      onClick={() => onDeleteCalculation(project.id, calculation.id)}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="calculation-fields">
                    <label>
                      Rate label
                      <input
                        type="text"
                        value={calculation.rateLabel}
                        onChange={(event) =>
                          onUpdateCalculation(project.id, calculation.id, {
                            rateLabel: event.target.value,
                          })
                        }
                        placeholder="Rate per kg"
                      />
                    </label>
                    <label>
                      Rate
                      <input
                        type="number"
                        min="0"
                        value={calculation.rate || ""}
                        onChange={(event) =>
                          onUpdateCalculation(project.id, calculation.id, {
                            rate: toNumber(event.target.value),
                          })
                        }
                        placeholder="0"
                      />
                    </label>
                    <label>
                      Multiplier label
                      <input
                        type="text"
                        value={calculation.multiplierLabel}
                        onChange={(event) =>
                          onUpdateCalculation(project.id, calculation.id, {
                            multiplierLabel: event.target.value,
                          })
                        }
                        placeholder="Weight in kg"
                      />
                    </label>
                    <label>
                      Multiplier
                      <input
                        type="number"
                        min="0"
                        value={calculation.multiplier || ""}
                        onChange={(event) =>
                          onUpdateCalculation(project.id, calculation.id, {
                            multiplier: toNumber(event.target.value),
                          })
                        }
                        placeholder="0"
                      />
                    </label>
                  </div>
                  <label>
                    Notes
                    <input
                      type="text"
                      value={calculation.notes}
                      onChange={(event) =>
                        onUpdateCalculation(project.id, calculation.id, {
                          notes: event.target.value,
                        })
                      }
                      placeholder="Formula context or supplier rate"
                    />
                  </label>
                  <div className="calculation-result">
                    <span>
                      {calculation.rateLabel || "Rate"} x{" "}
                      {calculation.multiplierLabel || "Multiplier"}
                    </span>
                    <strong>{formatCurrency(result)}</strong>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </EditableSection>
      )}

      {activePage === "history" && (
      <section className="editable-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">History</p>
            <h2>Saved project memory</h2>
          </div>
        </div>
        <div className="history-grid">
          <div className="history-card">
            <span>Created</span>
            <strong>{formatDateTime(project.createdAt)}</strong>
          </div>
          <div className="history-card">
            <span>Last updated</span>
            <strong>{formatDateTime(project.updatedAt)}</strong>
          </div>
          <div className="history-card">
            <span>Latest payment</span>
            <strong>
              {latestPayment
                ? `${formatCurrency(latestPayment.amount)} on ${latestPayment.date}`
                : "No payment logged"}
            </strong>
          </div>
          <div className="history-card">
            <span>Material summary</span>
            <strong>{materialSummary(project.materials)}</strong>
          </div>
        </div>
      </section>
      )}
    </div>
  );
}

function EditableSection({
  title,
  eyebrow,
  actionLabel,
  onAction,
  children,
}: {
  title: string;
  eyebrow: string;
  actionLabel: string;
  onAction: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="editable-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
        <button className="compact-button" type="button" onClick={onAction}>
          {actionLabel}
        </button>
      </div>
      {children}
    </section>
  );
}

export default App;
