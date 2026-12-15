import React, { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import ProgressCard from "../progress-card";
import TrackingHeader from "../header-card";
import Step1 from "./step1/index";
import Step2 from "./step2/index";
import Step3 from "./step3/index";
import Step4 from "./step4/index";
import Step5 from "./step5/index";
import Step6 from "./step6/index";
import Step7 from "./step7/index";
import Step8 from "./accounting/index";
import Step9 from "./step8/index";
import StepRestricted from "./step-restricted";
import { PenawaranChatPanel } from "@/components/penawaranChatPanel";
import { formatNomorPenawaran } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useDetailPenawaran } from "@/hooks/use-penawaran";
import { usePreloadBoQ } from "@/hooks/use-boq";
import { useDetailReviewInternal } from "@/hooks/use-review-internal";
import { useDetailFollowUp, useBatalkanFollowUp } from "@/hooks/use-follow-up";
import { canViewPengadaanStepWithAdminProyek } from "@/utils/step-access";

import BatalkanPermintaanCard from "./step5/BatalkanPermintaanCard";

// ── Helpers ────────────────────────────────────────────────────────────────
function getUserInfo() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    return {
      pegawaiId: user.pegawai?.id ?? "",
      divisi: user.pegawai?.divisi ?? "",
      role: user.role ?? "",
    };
  } catch {
    return { pegawaiId: "", divisi: "", role: "" };
  }
}

type Mode = "master" | "admin" | "sales" | "readonly" | "presales";

function detectMode(divisi: string, role: string): Mode {
  if (role === "MASTER") return "master";
  if (role === "SUPERVISI" && divisi === "SALES") return "admin";
  if (role === "PROJEK" && divisi === "SALES") return "sales";
  if (role === "PROJEK" && divisi === "PRESALES") return "presales";
  return "readonly";
}

function getNextButtonLabel(
  activeStep: number,
  isPermintaanSelesai: boolean,
  isBoQSelesai: boolean,
  isReviewInternalSelesai: boolean,
): string {
  if (activeStep === 1 && !isPermintaanSelesai)
    return "Permintaan Belum Selesai";
  if (activeStep === 2 && !isBoQSelesai) return "BoQ Belum Selesai";
  if (activeStep >= 3 && !isReviewInternalSelesai) return "Belum Tersedia";
  return "Selanjutnya";
}

function getStepNumber(step: string | undefined): number {
  switch (step) {
    case "PERMINTAAN_MASUK":
      return 1;
    case "PENYUSUNAN_BOQ":
      return 2;
    case "REVIEW_INTERNAL":
      return 3;
    case "PERSETUJUAN_MANAJEMEN":
      return 4;
    case "FOLLOW_UP":
      return 5;
    case "IMPLEMENTASI":
      return 6;
    case "BAST":
      return 7;
    case "GARANSI":
      return 8;
    case "PEMBAYARAN":
      return 9;
    default:
      return 1;
  }
}

function getStepName(step: string | undefined): string {
  switch (step) {
    case "PERMINTAAN_MASUK":
      return "Tahap 1 (Permintaan Masuk)";
    case "PENYUSUNAN_BOQ":
      return "Tahap 2 (Penyusunan BoQ)";
    case "REVIEW_INTERNAL":
      return "Tahap 3 (Review Internal)";
    case "PERSETUJUAN_MANAJEMEN":
      return "Tahap 4 (Persetujuan Manajemen)";
    case "FOLLOW_UP":
      return "Tahap 5 (Follow Up Klien)";
    case "IMPLEMENTASI":
      return "Tahap 6 (Implementasi)";
    case "BAST":
      return "Tahap 7 (BAST)";
    case "GARANSI":
      return "Tahap 8 (Garansi)";
    case "PEMBAYARAN":
      return "Tahap 9 (Accounting)";
    default:
      return "Tahap 1 (Permintaan Masuk)";
  }
}

const STEP_LABELS: Record<number, string> = {
  1: "Permintaan Masuk",
  2: "Penyusunan BoQ",
  3: "Review Internal",
  4: "Persetujuan Manajemen",
  5: "Follow Up Klien",
  6: "Implementasi",
  7: "BAST",
  8: "Garansi",
  9: "Accounting",
};

// ─── Main Component ─────────────────────────────────────────────────────────
export default function PenawaranPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const trackingId = id ?? "";
  const userInfo = getUserInfo();
  const mode = detectMode(userInfo.divisi, userInfo.role);

  const [activeStep, setActiveStep] = useState(1);
  const [hasSetInitialStep, setHasSetInitialStep] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeChatJudul, setActiveChatJudul] = useState<string>("");
  const [isRevisionModalOpen, setIsRevisionModalOpen] = useState(false);
  const [revisionTarget, setRevisionTarget] = useState<"step4" | "step5">(
    "step5",
  );

  function handleOpenChat(activityId: string, judul: string) {
    setActiveChatId(activityId);
    setActiveChatJudul(judul);
    setIsChatOpen(true);
  }

  const [step4Info, setStep4Info] = useState<{
    status: string;
    canAcc: boolean;
    canKonfirmasiUlang: boolean;
    isUpdating: boolean;
    onAcc: () => void;
    onPerluTindakan: (alasan: string) => void;
    onKonfirmasiUlang: () => void;
  } | null>(null);

  const [step5Info, setStep5Info] = useState<{
    status: string;
    canAcc: boolean;
    canKonfirmasiUlang: boolean;
    isUpdating: boolean;
    onAcc: () => void;
    onPerluTindakan: (alasan: string) => void;
    onKonfirmasiUlang: () => void;
  } | null>(null);

  // ── Data & Mutations ───────────────────────────────────────────────────
  const { data: penawaran, isLoading } = useDetailPenawaran(trackingId);
  const closeMutation = useBatalkanFollowUp(trackingId);
  const isCaseClosed = penawaran?.status === "DIBATALKAN";
  const canClose = !!penawaran && !isCaseClosed && penawaran.status !== "SELESAI" &&
    ["PERMINTAAN_MASUK", "PENYUSUNAN_BOQ", "REVIEW_INTERNAL", "PERSETUJUAN_MANAJEMEN", "FOLLOW_UP"].includes(penawaran.stepSaatIni) &&
    activeStep <= 5 &&
    (userInfo.role === "MASTER" ||
      ["MANAGER_OPERASIONAL", "DIREKTUR", "KOMISARIS"].includes(userInfo.divisi));

  const { data: boqData } = usePreloadBoQ(trackingId);
  // Dipakai buat cek "Admin Proyek" (step 6/7/8) — bukan divisi tetap, tapi
  // pegawai spesifik yang di-assign ke tracking ini lewat AssignAdminProyek.
  const { data: followUpData } = useDetailFollowUp(trackingId);

  // ── Derived Status ─────────────────────────────────────────────────────
  const permintaanStatus = penawaran?.permintaanMasuk?.status as
    | string
    | undefined;
  const isPermintaanSelesai = permintaanStatus === "SELESAI";

  const boqStatus = boqData?.status as string | undefined;
  const isBoQSelesai = boqStatus === "SELESAI";

  // Step 3
  const { data: reviewInternalData } = useDetailReviewInternal(trackingId);
  const isReviewInternalSelesai = reviewInternalData?.status === "SELESAI";

  // Step 4
  const isStep4Selesai = step4Info?.status === "SELESAI";

  // Step 5
  const isStep5Selesai = getStepNumber(penawaran?.stepSaatIni) > 5;

  function openRevisionModal(target: "step4" | "step5") {
    setRevisionTarget(target);
    setIsRevisionModalOpen(true);
  }

  // function handleRevisionConfirm(alasan: string) {
  //   if (revisionTarget === "step5") {
  //     step5Info?.onPerluTindakan(alasan);
  //   }
  //   setIsRevisionModalOpen(false);
  // }

  // "Admin Proyek" — bukan divisi tetap, tapi pegawai spesifik yang
  // di-assign ke tracking ini (via AssignAdminProyek di step Follow Up).
  // Pakai adminProyekId (ke-isi langsung begitu pertama kali di-assign,
  // Stage 3->4) -- BUKAN activityAdminProyek (itu baru ke-isi belakangan di
  // Stage 6 pas daily Upload Dokumen PO dibuat, jadi Admin Proyek yang
  // bersangkutan gak dapet akses sama sekali selama Stage 3-5 kalau pakai itu).
  const isAdminProyek =
    !!userInfo.pegawaiId &&
    followUpData?.adminProyekId === userInfo.pegawaiId;

  // Sales terkait (marketingId tracking ini) — dikasih akses ke Review
  // Internal (step 3) sama kayak Supervisi Sales (yang udah dicek langsung
  // lewat role+divisi di canViewPengadaanStep), tapi ini per-tracking.
  const isRelatedSales =
    !!userInfo.pegawaiId && penawaran?.marketingId === userInfo.pegawaiId;

  // BAST (step 7) & Garansi (step 8): hanya Admin Proyek (per-tracking),
  // MASTER, dan MANAGER_OPERASIONAL yang boleh add/edit/action —
  // target_hari_ini.md poin 2 (sinkron dengan backend canManageBastGaransi).
  const canManageBastGaransi =
    userInfo.role === "MASTER" ||
    userInfo.divisi === "MANAGER_OPERASIONAL" ||
    isAdminProyek;

  function hasStepPermission(step: number): boolean {
    return canViewPengadaanStepWithAdminProyek(
      step,
      userInfo.role,
      userInfo.divisi,
      isAdminProyek,
      isRelatedSales,
    );
  }

  // Accounting (step 9) punya aturan lama: kebuka lebih awal (progress >= 5)
  // walau belum sampe step-nya sendiri, khusus buat yang berwenang.
  const canAccessAccounting =
    hasStepPermission(9) && getStepNumber(penawaran?.stepSaatIni) >= 5;

  // Satu fungsi buat nentuin step ke-n boleh diakses atau enggak — dipakai
  // bareng buat disable tab ProgressCard & gating konten step. Step lain
  // (bukan 9) masih harus nurutin progress (gak boleh loncat ke depan),
  // Accounting punya pengecualian sendiri.
  function isStepBlocked(step: number): boolean {
    if (!hasStepPermission(step)) return true;
    if (step === 9) return !canAccessAccounting;
    return step > getStepNumber(penawaran?.stepSaatIni);
  }

  // Begitu data penawaran kemuat, buka langsung di tahap yang sedang berjalan
  // (bukan selalu mulai dari step 1) — cuma sekali di awal, biar navigasi
  // manual user sesudahnya (mis. cek step 3 lagi) gak ke-reset. Accounting
  // (step 9) sengaja gak pernah dijadiin landing pertama — sensitif, gak
  // semua orang boleh lihat, jadi biar dibuka manual doang kalau memang
  // berwenang, bukan ke-loncat otomatis pas pertama buka detail.
  //
  // Exception: ?step= (dari notifikasi, target_hari_ini.md poin 5 & 6) —
  // kalau user klik "Detail Pengadaan" dari notif termin/BAST, landing ke
  // step tujuan (mis. PEMBAYARAN → 9, BAST → 7) asal tidak isStepBlocked.
  useEffect(() => {
    if (!hasSetInitialStep && penawaran?.stepSaatIni) {
      const stepParam = searchParams.get("step");
      // Step enum yang valid buat deep-link (getStepNumber mengembalikan 1
      // untuk string tak dikenal, jadi validasi eksplisit dulu).
      const validStepParams = [
        "PENYUSUNAN_BOQ",
        "REVIEW_INTERNAL",
        "PERSETUJUAN_MANAJEMEN",
        "FOLLOW_UP",
        "IMPLEMENTASI",
        "BAST",
        "GARANSI",
        "PEMBAYARAN",
      ];
      if (stepParam && validStepParams.includes(stepParam)) {
        const targetStep = getStepNumber(stepParam);
        if (!isStepBlocked(targetStep)) {
          setActiveStep(targetStep);
          setHasSetInitialStep(true);
          return;
        }
      }
      const rawStep = getStepNumber(penawaran.stepSaatIni);
      setActiveStep(rawStep === 9 ? 8 : rawStep);
      setHasSetInitialStep(true);
    }
  }, [hasSetInitialStep, penawaran?.stepSaatIni, searchParams]);

  // ── Next Button ────────────────────────────────────────────────────────
  const isNextBlocked =
    (activeStep === 1 && !isPermintaanSelesai) ||
    (activeStep === 2 && !isBoQSelesai) ||
    (activeStep === 3 && !isReviewInternalSelesai) ||
    (activeStep === 4 && !isStep4Selesai) ||
    (activeStep === 5 && !isStep5Selesai) ||
    activeStep >= 6;

  if (isLoading) return <div className="p-10 text-center">Memuat...</div>;

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      <div className="max-w-[1440px] mx-auto w-full flex-1 p-6 pb-0 space-y-6">
        {/* Header */}
        <TrackingHeader
          title="Tracking Penawaran"
          project={penawaran?.jenisPenawaran?.join(", ") ?? "-"}
          code={
            formatNomorPenawaran(penawaran?.nomorPenawaran) === "-"
              ? "-"
              : `#${penawaran?.nomorPenawaran}`
          }
          company={penawaran?.perusahaan?.nama ?? "-"}
          status={penawaran?.stepSaatIni ?? "-"}
        />

        {/* Progress */}
        <ProgressCard
          steps={[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
            n,
            label: STEP_LABELS[n] || `Tahap ${n}`,
            status:
              n === activeStep
                ? "active"
                : n < activeStep
                  ? "done"
                  : "inactive",
            disabled: isStepBlocked(n),
          }))}
          onStepClick={(step) => {
            if (isStepBlocked(step)) return;
            setActiveStep(step);
          }}
        />

        {isCaseClosed && (
          <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-sm text-red-700">
            Penawaran sudah Case Closed. Riwayat tetap dapat dilihat, tetapi penawaran tidak bisa dilanjutkan.
          </div>
        )}
        {canClose && (
          <BatalkanPermintaanCard
            isBatalkan={closeMutation.isPending}
            onConfirm={(alasan) => closeMutation.mutate(alasan)}
          />
        )}
        {closeMutation.isError && (
          <p role="alert" className="text-sm text-red-600">{closeMutation.error.message}</p>
        )}

        {/* Step Content */}
        <fieldset disabled={isCaseClosed} className="min-w-0 bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
          {isStepBlocked(activeStep) ? (
            <StepRestricted
              currentStepName={getStepName(penawaran?.stepSaatIni)}
            />
          ) : (
            <>
              {activeStep === 1 && (
                <Step1
                  mode={mode}
                  trackingId={trackingId}
                  data={penawaran}
                  onChatClick={handleOpenChat}
                />
              )}
              {activeStep === 2 && (
                <Step2
                  mode={mode}
                  trackingId={trackingId}
                  data={penawaran}
                  onChatClick={handleOpenChat}
                  userDivisi={userInfo.divisi}
                />
              )}
              {activeStep === 3 && <Step3 trackingId={trackingId} />}
              {activeStep === 4 && (
                <Step4 trackingId={trackingId} onStatusChange={setStep4Info} />
              )}
              {activeStep === 5 && (
                <Step5
                  trackingId={trackingId}
                  onChatClick={handleOpenChat}
                  onStatusChange={setStep5Info}
                />
              )}
              {activeStep === 6 && (
                <Step6 trackingId={trackingId} onChatClick={handleOpenChat} />
              )}
              {activeStep === 7 && (
                <Step7 trackingId={trackingId} canManage={canManageBastGaransi} />
              )}
              {activeStep === 8 && (
                <Step9 trackingId={trackingId} canManage={canManageBastGaransi} />
              )}
              {activeStep === 9 && <Step8 trackingId={trackingId} />}
            </>
          )}
        </fieldset>

        {/* <>
          {activeStep === 1 && (
            <Step1
              mode={mode}
              trackingId={trackingId}
              data={penawaran}
              onChatClick={handleOpenChat}
            />
          )}
          {activeStep === 2 && (
            <Step2
              mode={mode}
              trackingId={trackingId}
              data={penawaran}
              onChatClick={handleOpenChat}
              userDivisi={userInfo.divisi}
            />
          )}
          {activeStep === 3 && <Step3 trackingId={trackingId} />}
          {activeStep === 4 && (
            <Step4 trackingId={trackingId} onStatusChange={setStep4Info} />
          )}
          {activeStep === 5 && (
            <Step5
              trackingId={trackingId}
              onChatClick={handleOpenChat}
              onStatusChange={setStep5Info}
            />
          )}
          {activeStep === 6 && (
            <Step6 trackingId={trackingId} onChatClick={handleOpenChat} />
          )}
          {activeStep === 7 && <Step7 trackingId={trackingId} />}
          {activeStep === 8 && <Step9 />}
          {activeStep === 9 && <Step8 trackingId={trackingId} />}
        </> */}
      </div>

      {/* Bottom Action Bar */}
      <div className="sticky bottom-0 bg-white/80 backdrop-blur-md border-t py-4 z-50 mt-6">
        <div className="max-w-[1440px] mx-auto w-full px-6 flex justify-end items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setActiveStep((p) => Math.max(1, p - 1))}
            disabled={activeStep === 1}
          >
            Sebelumnya
          </Button>

          <Button
            onClick={() => setActiveStep((p) => Math.min(9, p + 1))}
            disabled={isNextBlocked}
            className="bg-cyan-500 hover:bg-cyan-600"
          >
            Selanjutnya
          </Button>
        </div>
      </div>

      {/* Chat Panel */}
      {activeChatId && (
        <PenawaranChatPanel
          activityId={activeChatId}
          activityJudul={activeChatJudul}
          open={isChatOpen}
          onClose={() => {
            setIsChatOpen(false);
            setActiveChatId(null);
          }}
          currentPegawaiId={userInfo.pegawaiId}
        />
      )}
    </div>
  );
}
