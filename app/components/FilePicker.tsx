"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "./ui";

/** اختيار ملف مع معاينة للصور والتحقق من النوع والحجم قبل الرفع — ومع onLinkChange يقدر المستخدم يلصق رابط صورة بدل الرفع */
export function FilePicker({
  label,
  hint,
  accept,
  maxMb,
  file,
  onChange,
  required,
  currentUrl,
  round,
  link,
  onLinkChange,
}: {
  label: string;
  hint?: string;
  accept: string;
  maxMb: number;
  file: File | null;
  onChange: (f: File | null, error?: string) => void;
  required?: boolean;
  currentUrl?: string | null;
  round?: boolean;
  link?: string;
  onLinkChange?: (url: string) => void;
}) {
  const [mode, setMode] = useState<"file" | "link">(link ? "link" : "file");
  const [linkBroken, setLinkBroken] = useState(false);
  const preview = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const linkPreview = mode === "link" && link && /^https:\/\//i.test(link) && !linkBroken ? link : null;
  const shown = mode === "link" ? linkPreview || currentUrl : preview || (!file ? currentUrl : null);

  const switchMode = (m: "file" | "link") => {
    if (m === mode) return;
    setMode(m);
    if (m === "link") onChange(null);
    else onLinkChange?.("");
  };

  const thumb = (
    <div
      className={`w-16 h-16 shrink-0 overflow-hidden bg-white/[0.04] border border-white/10 flex items-center justify-center ${
        round ? "rounded-full" : "rounded-lg"
      }`}
    >
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt="" className="w-full h-full object-cover" onError={() => mode === "link" && setLinkBroken(true)} />
      ) : (
        <Icon name={mode === "link" ? "image" : file?.type === "application/pdf" ? "file" : "upload"} className="w-6 h-6 text-zinc-500" />
      )}
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <p className="block text-xs font-semibold text-zinc-400">
          {label} {required && <span className="text-orange-400">*</span>}
        </p>
        {onLinkChange && (
          <div className="inline-flex rounded-lg border border-white/10 bg-[#0D1014] p-0.5 text-[11px] font-bold">
            {(["file", "link"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`px-2.5 h-7 rounded-md transition ${mode === m ? "bg-orange-500/15 text-orange-300" : "text-zinc-500 hover:text-zinc-300"}`}
              >
                {m === "file" ? "رفع من الجهاز" : "رابط صورة"}
              </button>
            ))}
          </div>
        )}
      </div>
      {mode === "link" && onLinkChange ? (
        <div className="flex items-center gap-4 rounded-xl border border-dashed border-white/15 bg-[#0D1014] p-3">
          {thumb}
          <div className="min-w-0 flex-1">
            <input
              type="url"
              dir="ltr"
              inputMode="url"
              placeholder="https://example.com/logo.png"
              value={link ?? ""}
              onChange={(e) => {
                setLinkBroken(false);
                onLinkChange(e.target.value.trim());
              }}
              className="w-full h-10 rounded-lg bg-white/[0.03] border border-white/10 px-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-orange-500/60"
            />
            <p className={`text-[11px] mt-1 ${linkBroken || (link && !/^https:\/\//i.test(link)) ? "text-red-300" : "text-zinc-500"}`}>
              {link && !/^https:\/\//i.test(link)
                ? "الرابط لازم يبدأ بـ https://"
                : linkBroken
                ? "ما قدرنا نعرض الصورة من هذا الرابط — تأكد إنه رابط صورة مباشر"
                : "رابط مباشر لصورة يبدأ بـ https://"}
            </p>
          </div>
        </div>
      ) : (
      <label className="flex items-center gap-4 rounded-xl border border-dashed border-white/15 bg-[#0D1014] p-3 cursor-pointer hover:border-orange-500/50 transition">
        {thumb}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-zinc-200 truncate">{file ? file.name : "اختر ملف من جهازك"}</p>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            {file ? `${(file.size / 1024 / 1024).toFixed(2)} ميجا` : hint || `الحد الأقصى ${maxMb} ميجا`}
          </p>
        </div>
        {file && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onChange(null);
            }}
            className="w-8 h-8 rounded-lg text-zinc-400 hover:text-red-300 hover:bg-red-500/10 flex items-center justify-center"
            title="إزالة"
          >
            <Icon name="x" className="w-4 h-4" />
          </button>
        )}
        <input
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            e.target.value = "";
            if (!f) return;
            const allowed = accept.split(",").map((t) => t.trim());
            if (!allowed.includes(f.type)) return onChange(null, "نوع الملف غير مدعوم");
            if (f.size > maxMb * 1024 * 1024) return onChange(null, `حجم الملف أكبر من ${maxMb} ميجا`);
            onChange(f);
          }}
        />
      </label>
      )}
    </div>
  );
}
