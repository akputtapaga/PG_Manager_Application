"use client";

import { useActionState, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { Camera, Check, IdCard, Loader2, RotateCcw } from "lucide-react";
import { useToast, type ActionResult } from "@/components/client";
import { Input, Select, buttonClass, cx } from "@/components/ui";

const STEPS = ["About you", "ID & selfie", "Agreement", "App PIN"];

/** Shrinks phone photos (often 5-8 MB) to ~1600px JPEG before upload. */
async function compress(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 900_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export function JoinWizard({ action, sections }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult>; sections: { title: string; body: string }[] }) {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<Record<string, string>>({ idType: "Driving licence", occupation: "Working professional" });
  const [idDoc, setIdDoc] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const toast = useToast();
  // Handle the result when the action resolves (the page may re-render underneath us).
  const [, formAction, pending] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const r = await action(prev, fd);
    if (r?.ok && r.redirect) window.location.assign(r.redirect);
    else if (r?.error) toast(r.error, "error");
    return r;
  }, null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setData((d) => ({ ...d, [k]: e.target.value }));

  const need = (keys: string[]) => keys.every((k) => (data[k] ?? "").trim().length > 0);
  const canNext = [
    need(["name", "phone", "workplace", "homeAddress", "emergencyName", "emergencyPhone"]),
    need(["idNumber"]) && !!idDoc && !!selfie && (data.idType !== "Aadhaar" || data.maskedId === "on"),
    !!signature && agree,
    /^\d{4}$/.test(data.pin ?? "") && data.pin === data.pin2,
  ][step];

  const submit = () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) if (k !== "pin2") fd.set(k, v);
    fd.set("idDoc", idDoc!);
    fd.set("selfie", selfie!);
    fd.set("signature", signature!);
    fd.set("agree", "on");
    startTransition(() => formAction(fd));
  };

  return (
    <div className="mt-6">
      <ol className="mb-6 grid grid-cols-4 gap-1.5" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <div className={cx("h-1 rounded-full transition-colors", i <= step ? "bg-accent" : "bg-stone")} />
            <p className={cx("mt-1.5 text-[11.5px]", i === step ? "font-medium text-ink" : "text-faint")}>{s}</p>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="rise space-y-3">
          <Input label="Full name (as on ID)" value={data.name ?? ""} onChange={set("name")} autoComplete="name" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Mobile (WhatsApp)" inputMode="tel" value={data.phone ?? ""} onChange={set("phone")} autoComplete="tel" />
            <Input label="Date of birth" type="date" value={data.dob ?? ""} onChange={set("dob")} />
          </div>
          <Input label="Email" type="email" value={data.email ?? ""} onChange={set("email")} autoComplete="email" />
          <div className="grid grid-cols-2 gap-3">
            <Select label="You are a" value={data.occupation} onChange={set("occupation")}>
              <option>Working professional</option>
              <option>Student</option>
              <option>Other</option>
            </Select>
            <Input label="Company / college" value={data.workplace ?? ""} onChange={set("workplace")} />
          </div>
          <Input label="Permanent home address" value={data.homeAddress ?? ""} onChange={set("homeAddress")} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Emergency contact" value={data.emergencyName ?? ""} onChange={set("emergencyName")} placeholder="Parent / guardian" />
            <Input label="Their mobile" inputMode="tel" value={data.emergencyPhone ?? ""} onChange={set("emergencyPhone")} />
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="rise space-y-4">
          <div className="grid grid-cols-[1fr_1.3fr] gap-3">
            <Select label="ID type" value={data.idType} onChange={set("idType")}>
              <option>Driving licence</option>
              <option>Passport</option>
              <option>Voter ID</option>
              <option>PAN</option>
              <option>Aadhaar</option>
            </Select>
            <Input label="ID number" value={data.idNumber ?? ""} onChange={set("idNumber")} />
          </div>
          {data.idType === "Aadhaar" && (
            <label className="flex items-start gap-3 text-[13.5px]">
              <input type="checkbox" className="mt-0.5 size-4" data-testid="masked-id" checked={data.maskedId === "on"} onChange={(e) => setData((d) => ({ ...d, maskedId: e.target.checked ? "on" : "" }))} />
              <span>I am uploading a masked Aadhaar (only the last 4 digits visible). You can download one from the UIDAI website.</span>
            </label>
          )}
          <PhotoPick label="Photo of your ID (front)" icon={<IdCard className="size-6" />} file={idDoc} onPick={async (f) => setIdDoc(await compress(f))} accept="image/*,application/pdf" capture="environment" testid="id-input" />
          <PhotoPick label="Take a selfie" icon={<Camera className="size-6" />} file={selfie} onPick={async (f) => setSelfie(await compress(f))} accept="image/*" capture="user" round testid="selfie-input" />
          <p className="text-[12.5px] text-faint">Only the PG owner can see these. They&apos;re used for police verification.</p>
        </div>
      )}

      {step === 2 && (
        <div className="rise space-y-4">
          <div className="max-h-[42dvh] space-y-3.5 overflow-y-auto rounded-[14px] border border-stone bg-paper p-4 text-[13.5px] leading-relaxed">
            {sections.map((s, i) => (
              <div key={s.title}>
                <p className="font-semibold">
                  {i + 1}. {s.title}
                </p>
                <p className="text-ink/80">{s.body.replace("{name}", data.name || "the resident").replace("{phone}", data.phone || "")}</p>
              </div>
            ))}
          </div>
          <SignaturePad onChange={setSignature} />
          <label className="flex items-start gap-3 pb-6 text-[14px]">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4" data-testid="agree" />
            <span>
              I have read and agree to this agreement, the house rules and the{" "}
              <a href="/privacy" target="_blank" className="underline underline-offset-4">
                privacy policy
              </a>
              .
            </span>
          </label>
        </div>
      )}

      {step === 3 && (
        <div className="rise space-y-4">
          <p className="text-[14.5px] text-graphite">Choose a PIN for the tenant app. You&apos;ll use it with your mobile number to pay rent, get receipts and raise complaints.</p>
          <div className="grid grid-cols-2 gap-3">
            <Input label="4-digit PIN" type="password" inputMode="numeric" maxLength={4} value={data.pin ?? ""} onChange={(e) => setData((d) => ({ ...d, pin: e.target.value.replace(/\D/g, "") }))} />
            <Input label="Repeat PIN" type="password" inputMode="numeric" maxLength={4} value={data.pin2 ?? ""} onChange={(e) => setData((d) => ({ ...d, pin2: e.target.value.replace(/\D/g, "") }))} />
          </div>
          {data.pin2?.length === 4 && data.pin !== data.pin2 && <p className="text-[13px] text-overdue">PINs don&apos;t match</p>}
        </div>
      )}

      <div className="sticky bottom-0 mt-8 flex gap-3 bg-canvas/90 py-3 backdrop-blur">
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} className={buttonClass("secondary", "lg")}>
            Back
          </button>
        )}
        {step < 3 ? (
          <button type="button" disabled={!canNext} onClick={() => setStep(step + 1)} className={buttonClass("primary", "lg") + " flex-1"}>
            Continue
          </button>
        ) : (
          <button type="button" disabled={!canNext || pending} onClick={submit} className={buttonClass("primary", "lg") + " flex-1"}>
            {pending ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-5" />} Finish check-in
          </button>
        )}
      </div>
    </div>
  );
}

function PhotoPick({
  label,
  icon,
  file,
  onPick,
  accept,
  capture,
  round,
  testid,
}: {
  label: string;
  icon: React.ReactNode;
  file: File | null;
  onPick: (f: File) => void;
  accept: string;
  capture: "user" | "environment";
  round?: boolean;
  testid: string;
}) {
  const url = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return (
    <label className={cx("flex cursor-pointer items-center gap-4 rounded-[14px] border p-4 transition", file ? "border-paid/40 bg-paid-soft/50" : "border-dashed border-stone-strong bg-paper hover:bg-sunken")}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className={cx("size-16 object-cover", round ? "rounded-full" : "rounded-[10px]")} />
      ) : (
        <span className={cx("grid size-16 place-items-center bg-sunken text-graphite", round ? "rounded-full" : "rounded-[10px]")}>{icon}</span>
      )}
      <span className="flex-1">
        <span className="block text-[14.5px] font-medium">{label}</span>
        <span className="text-[12.5px] text-graphite">{file ? "Looks good · tap to change" : "Tap to open camera"}</span>
      </span>
      {file && <Check className="size-5 text-paid" />}
      <input type="file" accept={accept} capture={capture} className="sr-only" data-testid={testid} onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0])} />
    </label>
  );
}

function SignaturePad({ onChange }: { onChange: (d: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);
  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1a1917";
  }, []);
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[13px] font-medium">Sign here</span>
        <button
          type="button"
          className="flex items-center gap-1 text-[12.5px] text-graphite"
          onClick={() => {
            const c = ref.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            dirty.current = false;
            onChange(null);
          }}
        >
          <RotateCcw className="size-3.5" /> Clear
        </button>
      </div>
      <canvas
        ref={ref}
        data-testid="signature"
        className="h-36 w-full touch-none rounded-[14px] border border-stone-strong bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          const [x, y] = pos(e);
          const ctx = ref.current!.getContext("2d")!;
          ctx.beginPath();
          ctx.moveTo(x, y);
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const [x, y] = pos(e);
          const ctx = ref.current!.getContext("2d")!;
          ctx.lineTo(x, y);
          ctx.stroke();
          dirty.current = true;
        }}
        onPointerUp={() => {
          drawing.current = false;
          if (dirty.current) onChange(ref.current!.toDataURL("image/png"));
        }}
      />
    </div>
  );
}
