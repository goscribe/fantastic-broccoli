"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Upload } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UploadNotesArt } from "@/components/graphics/own-notes-art";
import { landingPrimary } from "@/components/design/landing-page";
import { QUIZ_SIGNUP_HREF, rememberQuizIntent } from "@/lib/quiz-intent";
import { cn } from "@/lib/utils";

/**
 * "Sign up with Google" for the quiz page: the intent is kept in this browser
 * first, so home opens on "Upload your notes" when Google sends them back.
 */
export function QuizGoogleButton({ className }: { className?: string }) {
  return <GoogleSignInButton newAccount prominent label="Sign up with Google" onStart={() => rememberQuizIntent()} className={className} />;
}

/** A signup link that keeps the quiz intent (also carried as `?intent=quiz`, for a browser with storage blocked). */
export function QuizSignupLink({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Link href={QUIZ_SIGNUP_HREF} onClick={() => rememberQuizIntent()} className={className}>
      {children}
    </Link>
  );
}

/**
 * The upload box above the fold. A file can only be read once there is an
 * account to keep it in, so the box (and a file dropped on it) leads to
 * signup, which leads straight back to this upload; it says so under it.
 */
export function QuizUploadBox({ className }: { className?: string }) {
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const go = () => {
    rememberQuizIntent();
    router.push(QUIZ_SIGNUP_HREF);
  };
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  return (
    <div
      data-quiz-upload
      className={cn(
        "rounded-[var(--r-panel)] border-2 border-dashed bg-[var(--accent-tint)] p-5 text-center transition-colors sm:p-7",
        dragging ? "border-accent" : "border-[#cfc6f6]",
        className,
      )}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        // The browser would open the file; the upload happens after signup.
        e.preventDefault();
        setDragging(false);
        go();
      }}
    >
      <UploadNotesArt className="mx-auto h-[88px] w-[88px] text-[#5a43d1] sm:h-[120px] sm:w-[120px]" />
      <p className="mt-2 text-[17px] font-extrabold leading-snug sm:text-[19px]">
        {dragging ? (
          "Drop to start"
        ) : (
          <>
            <span className="sm:hidden">A PDF, slides, a doc or a photo of a page</span>
            <span className="hidden sm:inline">Drop a PDF, slides, a doc or a photo here</span>
          </>
        )}
      </p>
      <QuizSignupLink className={cn(landingPrimary, "mt-4 h-[52px] w-full gap-2 px-6 text-[16px] sm:w-auto")}>
        <Upload className="size-4 shrink-0" strokeWidth={2.6} aria-hidden />
        Upload your notes
      </QuizSignupLink>
      <p className="mt-3 text-small text-muted-foreground">You&rsquo;ll make a free account first, then choose your file.</p>
    </div>
  );
}
