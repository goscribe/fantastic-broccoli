"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ScribeLogo } from "@/components/graphics/logo";
import { signUp, signIn } from "@/lib/api/auth";
import { reportSignupConversion } from "@/lib/gtag";
import { useI18n } from "@/lib/i18n";
import { rememberSignupCourse } from "@/lib/known-course";
import { rememberSignupIntent, signupIntentFromQuery } from "@/lib/quiz-intent";
import { publicNotesApi } from "@/lib/api/public-notes";
import "@/lib/i18n/quiz-path";
import "@/lib/i18n/misc";
import {
  GoogleSignInButton,
  AuthDivider,
} from "@/components/auth/google-sign-in-button";
import { AuthScene } from "@/components/auth/auth-scene";
import { Input } from "@/components/ui/input";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
export default function SignupPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Came from the quiz generator page (?intent=quiz): the subtitle says what happens next. */
  const [quiz, setQuiz] = useState(false);
  /** Came from the grade calculator with a course (?intent=course&course=…): its Quick 5 starts after signup. */
  const [course, setCourse] = useState<{ id: string; title?: string } | null>(null);

  useEffect(() => {
    // A note page's "Sign up" names its course and topic (?course=…&topic=…): kept so home can start there.
    rememberSignupCourse(window.location.search);
    // The quiz generator page's "Sign up" (?intent=quiz): kept so home opens on the upload, also after Google sign-in.
    // The grade calculator's (?intent=course): retires an older quiz intent, so the course's Quick 5 starts.
    rememberSignupIntent(window.location.search);
    // Read after mount: the page is prerendered without its query.
    const intent = signupIntentFromQuery(window.location.search, Date.now());
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuiz(intent?.kind === "quiz");
    if (intent?.kind !== "course") return;
    setCourse({ id: intent.courseId });
    // The course's name for the subtitle, from the public catalogue (no login); the generic line until then, or if it fails.
    let live = true;
    publicNotesApi
      .courses()
      .then((list) => {
        const title = list.find((c) => c.id === intent.courseId)?.title;
        if (live && title) setCourse({ id: intent.courseId, title });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signUp(name, email, password);
      reportSignupConversion();
      await signIn(email, password);
      // Back where they came from (a notes Quick 5 claims its results there); home otherwise. Same-site paths only.
      const target = new URLSearchParams(window.location.search).get("redirect");
      router.push(target && target.startsWith("/") && !target.startsWith("//") && !target.startsWith("/\\") ? target : "/");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("misc.signUpFailed"));
      setBusy(false);
    }
  };

  return (
    <AuthScene>
      <div className="flex justify-center">
        <Link href="/landing" aria-label="Scribe home">
          <ScribeLogo />
        </Link>
      </div>

        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight">
            {t("misc.createYourAccount")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {course
              ? course.title
                ? t("quizPath.courseSignupSubtitle").replace("{course}", course.title)
                : t("quizPath.courseSignupSubtitleAny")
              : t(quiz ? "quizPath.signupSubtitle" : "misc.signupSubtitle")}
          </p>
        </div>

        {/* Google first: one tap, and the email arrives verified. */}
        <GoogleSignInButton newAccount prominent label={t("misc.signUpWithGoogle")} />

        <AuthDivider />

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="name" className="text-[13px] font-medium text-foreground">
              {t("misc.name")}
            </label>
            <Input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("misc.yourName")}
              required
              autoComplete="name"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="email" className="text-[13px] font-medium text-foreground">
              {t("misc.email")}
            </label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@school.edu"
              required
              autoComplete="email"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="text-[13px] font-medium text-foreground"
            >
              {t("misc.password")}
            </label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("misc.atLeast8Chars")}
                required
                minLength={8}
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword ? t("misc.hidePassword") : t("misc.showPassword")
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-faint hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-rose">{error}</p>}

          <Button type="submit" size="md" variant="secondary" className="w-full gap-2" disabled={busy}>
            {busy ? t("misc.creatingAccount") : t("misc.createAccount")}
            {!busy && <ArrowRight className="h-4 w-4" />}
          </Button>
          <p className="text-center text-xs text-faint">
            By creating an account you agree to our{" "}
            <Link href="/terms" className="underline hover:text-foreground">
              Terms of service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline hover:text-foreground">
              Privacy policy
            </Link>
            .
          </p>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {t("misc.alreadyHaveAccount")}{" "}
          <Link
            href="/login"
            className="font-medium text-foreground hover:underline"
          >
            {t("misc.signIn")}
          </Link>
        </p>
    </AuthScene>
  );
}
