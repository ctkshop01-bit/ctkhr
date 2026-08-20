import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Camera, ShieldAlert, Video, Loader2, CheckCircle2 } from "lucide-react";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import Badge from "@/components/ui/Badge";
import { useT } from "@/i18n/useT";
import { cn } from "@/lib/utils";
import { readFileAsDataUrl, shouldUseOriginalImageFile } from "@/components/common/photoUpload";

export type CameraPermissionState =
  | "NOT_REQUESTED"
  | "REQUESTING"
  | "GRANTED"
  | "DENIED"
  | "UNAVAILABLE"
  | "ERROR";

type Result = { photoDataUrl: string; capturedAtISO: string; reason?: string; hourlyRate?: string };

const MAX_IMAGE_SIDE = 480;
const JPEG_QUALITY = 0.58;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image_load_failed"));
    img.src = src;
  });
}

async function compressImageSrc(src: string) {
  const img = await loadImage(src);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_not_supported");
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

function PhotoPickerButton({
  label,
  disabled,
  capture,
  onFileChange,
}: {
  label: string;
  disabled?: boolean;
  capture?: "user" | "environment";
  onFileChange: (file?: File | null) => void;
}) {
  return (
    <div
      className={cn(
        "relative inline-flex h-10 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70 text-sm font-medium text-zinc-100 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.55)] transition hover:bg-zinc-900",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      <span className="inline-flex h-full items-center justify-center px-4">{label}</span>
      <input
        type="file"
        accept="image/*,.heic,.heif"
        capture={capture}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onClick={e => {
          e.currentTarget.value = "";
        }}
        onChange={e => onFileChange(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}

export default function PhotoPunchDialog({
  open,
  title,
  description,
  requireReason,
  requireHourlyRate,
  confirmText,
  allowDirectGpsClock,
  onClose,
  onConfirm,
  onDirectGpsConfirm,
}: {
  open: boolean;
  title: string;
  description?: string;
  requireReason?: boolean;
  requireHourlyRate?: boolean;
  confirmText: string;
  allowDirectGpsClock?: boolean;
  onClose: () => void;
  onConfirm: (result: Result) => void;
  onDirectGpsConfirm?: (reason?: string, hourlyRate?: string) => void;
}) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<CameraPermissionState>("NOT_REQUESTED");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [processing, setProcessing] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach(tr => tr.stop());
      } catch (err) {
        console.warn("Failed stopping camera tracks:", err);
      }
      streamRef.current = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    onClose();
  }, [onClose, stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    // Zero automatic camera permission request on mount/open!
    setCameraState("NOT_REQUESTED");
    setCameraError(null);
    setPhotoDataUrl(null);
    setReason("");
    setHourlyRate("");
    setProcessing(false);
  }, [open, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const requestCameraPermission = useCallback(async () => {
    setCameraState("REQUESTING");
    setCameraError(null);

    // Environment and Security check
    if (typeof window === "undefined") {
      setCameraState("UNAVAILABLE");
      setCameraError(t("punch.cameraUnavailableDesc"));
      return;
    }

    if (window.isSecureContext === false) {
      console.warn("Camera request blocked: window.isSecureContext is false");
      setCameraState("UNAVAILABLE");
      setCameraError(t("punch.cameraUnavailableDesc"));
      return;
    }

    if (!("mediaDevices" in navigator) || typeof navigator.mediaDevices?.getUserMedia !== "function") {
      console.warn("Camera request blocked: mediaDevices.getUserMedia not supported");
      setCameraState("UNAVAILABLE");
      setCameraError(t("punch.cameraUnavailableDesc"));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });

      streamRef.current = stream;
      setCameraState("GRANTED");

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(err => {
          console.warn("Video element play exception:", err);
        });
      }
    } catch (err: unknown) {
      const errorName = (err as { name?: string })?.name || "";
      console.warn("Camera getUserMedia denied or failed:", errorName, err);

      if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
        setCameraState("DENIED");
        setCameraError(t("punch.cameraDeniedDesc"));
      } else {
        setCameraState("UNAVAILABLE");
        setCameraError(t("punch.cameraUnavailableDesc"));
      }
    }
  }, [t]);

  const takeShot = async () => {
    const v = videoRef.current;
    if (!v) return;
    const vw = v.videoWidth || 0;
    const vh = v.videoHeight || 0;
    if (!vw || !vh) return;
    const targetW = Math.min(MAX_IMAGE_SIDE, vw);
    const targetH = Math.round((targetW / vw) * vh);
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, targetW, targetH);
    setProcessing(true);
    try {
      const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
      const compressed = await compressImageSrc(dataUrl);
      setPhotoDataUrl(compressed);
      // Immediately stop camera stream after successful capture
      stopCamera();
    } finally {
      setProcessing(false);
    }
  };

  const handleFileChange = (file?: File | null) => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setProcessing(true);
    const readPhoto = shouldUseOriginalImageFile(file)
      ? readFileAsDataUrl(file)
      : compressImageSrc(objectUrl).catch(() => readFileAsDataUrl(file));

    readPhoto
      .then(dataUrl => {
        setPhotoDataUrl(dataUrl);
        stopCamera();
      })
      .finally(() => {
        URL.revokeObjectURL(objectUrl);
        setProcessing(false);
      });
  };

  const canConfirm = useMemo(() => {
    if (!photoDataUrl) return false;
    if (requireReason && !reason.trim()) return false;
    if (requireHourlyRate && !hourlyRate.trim()) return false;
    return true;
  }, [hourlyRate, photoDataUrl, reason, requireHourlyRate, requireReason]);

  const canDirectConfirm = useMemo(() => {
    if (requireReason && !reason.trim()) return false;
    if (requireHourlyRate && !hourlyRate.trim()) return false;
    return true;
  }, [hourlyRate, reason, requireHourlyRate, requireReason]);

  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      onClose={handleClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={handleClose}>
            {t("action.cancel")}
          </Button>

          {allowDirectGpsClock && onDirectGpsConfirm && !photoDataUrl ? (
            <Button
              variant="secondary"
              disabled={!canDirectConfirm || processing}
              onClick={() => {
                onDirectGpsConfirm(
                  requireReason ? reason.trim() : undefined,
                  requireHourlyRate ? hourlyRate.trim() : undefined,
                );
              }}
            >
              {t("punch.directGpsClock")}
            </Button>
          ) : null}

          <Button
            disabled={!canConfirm || processing}
            onClick={() => {
              if (!photoDataUrl) return;
              onConfirm({
                photoDataUrl,
                capturedAtISO: new Date().toISOString(),
                reason: requireReason ? reason.trim() : undefined,
                hourlyRate: requireHourlyRate ? hourlyRate.trim() : undefined,
              });
            }}
          >
            {confirmText}
          </Button>
        </div>
      }
    >
      <div className="grid gap-4">
        {/* Main Preview / Notice Box */}
        <div className="relative overflow-hidden rounded-2xl border border-zinc-900/60 bg-zinc-950/40 p-1">
          {processing ? (
            <div className="flex h-64 flex-col items-center justify-center p-4 text-sm text-zinc-300 gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
              <span>{t("punch.processing")}</span>
            </div>
          ) : photoDataUrl ? (
            <div className="relative h-64 w-full">
              <img src={photoDataUrl} alt={t("punch.photoAlt")} className="h-64 w-full rounded-xl object-cover" />
              <div className="absolute top-3 left-3">
                <Badge tone="good">
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  {t("punch.uploadSuccess")}
                </Badge>
              </div>
            </div>
          ) : cameraState === "GRANTED" ? (
            <div className="relative h-64 w-full overflow-hidden rounded-xl bg-black">
              <video
                ref={el => {
                  videoRef.current = el;
                  if (el && streamRef.current && el.srcObject !== streamRef.current) {
                    el.srcObject = streamRef.current;
                    el.play().catch(() => undefined);
                  }
                }}
                muted
                playsInline
                className="h-64 w-full object-cover"
              />
              {/* Face Frame Overlay */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex h-44 w-44 items-center justify-center rounded-full border-2 border-dashed border-emerald-400/80 shadow-[0_0_25px_rgba(52,211,153,0.3)]">
                  <span className="rounded-full bg-black/60 px-3 py-1 text-[11px] font-medium text-emerald-300">
                    {t("punch.faceFrame")}
                  </span>
                </div>
              </div>
              <div className="absolute top-3 left-3">
                <Badge tone="good">
                  <Video className="mr-1 h-3 w-3" />
                  {t("punch.cameraActive")}
                </Badge>
              </div>
            </div>
          ) : cameraState === "NOT_REQUESTED" ? (
            <div className="flex h-64 flex-col items-center justify-center p-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400">
                <Camera className="h-6 w-6" />
              </div>
              <div className="text-base font-semibold text-zinc-100">{t("punch.faceNoticeTitle")}</div>
              <div className="mt-1 max-w-xs text-xs text-zinc-400">{t("punch.faceNoticeDesc")}</div>
              <div className="mt-5">
                <Button onClick={requestCameraPermission}>
                  <Camera className="mr-1.5 h-4 w-4" />
                  {t("punch.allowCamera")}
                </Button>
              </div>
            </div>
          ) : cameraState === "REQUESTING" ? (
            <div className="flex h-64 flex-col items-center justify-center p-6 text-center">
              <Loader2 className="mb-3 h-8 w-8 animate-spin text-emerald-400" />
              <div className="text-sm font-medium text-zinc-200">{t("punch.requestingPermission")}</div>
              <div className="mt-1 text-xs text-zinc-400">{t("punch.allowPrompt")}</div>
            </div>
          ) : cameraState === "DENIED" ? (
            <div className="flex h-64 flex-col items-center justify-center p-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-400">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="text-base font-semibold text-rose-200">{t("punch.cameraDeniedTitle")}</div>
              <div className="mt-1 max-w-xs text-xs text-zinc-400">{cameraError || t("punch.cameraDeniedDesc")}</div>
              <div className="mt-5">
                <Button variant="secondary" onClick={requestCameraPermission}>
                  {t("punch.tryAgain")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center p-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="text-base font-semibold text-amber-200">{t("punch.cameraUnavailableTitle")}</div>
              <div className="mt-1 max-w-xs text-xs text-zinc-400">{cameraError || t("punch.cameraUnavailableDesc")}</div>
              <div className="mt-5">
                <Button variant="secondary" onClick={requestCameraPermission}>
                  {t("punch.tryAgain")}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {cameraState === "GRANTED" && !photoDataUrl ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void takeShot()} disabled={processing}>
                <Camera className="mr-1.5 h-4 w-4" />
                {t("punch.startVerification")}
              </Button>
              <Button variant="secondary" onClick={() => setCameraState("NOT_REQUESTED")}>
                {t("action.cancel")}
              </Button>
            </div>
          ) : photoDataUrl ? (
            <Button
              variant="secondary"
              onClick={() => {
                setPhotoDataUrl(null);
                setCameraState("NOT_REQUESTED");
              }}
              disabled={processing}
            >
              {t("punch.retake")}
            </Button>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <PhotoPickerButton label={t("punch.uploadAlbum")} disabled={processing} onFileChange={handleFileChange} />
          </div>
        </div>

        {/* Inputs if required */}
        {requireReason ? (
          <div className="grid gap-2">
            <div className="text-xs font-medium text-zinc-300">{t("employee.requests.overtimeReason")}</div>
            <Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder={t("employee.requests.overtimeReasonPH")} />
          </div>
        ) : null}

        {requireHourlyRate ? (
          <div className="grid gap-2">
            <div className="text-xs font-medium text-zinc-300">{t("employee.requests.overtimeHourlyRate")}</div>
            <Input type="number" step="0.01" value={hourlyRate} onChange={e => setHourlyRate(e.target.value)} placeholder={t("employee.requests.overtimeHourlyRatePH")} />
          </div>
        ) : null}

        <div className="text-xs text-zinc-500">
          {processing
            ? t("punch.compressHint")
            : cameraState === "DENIED" || cameraState === "UNAVAILABLE"
              ? t("punch.uploadFallbackHint")
              : t("punch.photoRequiredHint")}
        </div>
      </div>
    </Dialog>
  );
}
