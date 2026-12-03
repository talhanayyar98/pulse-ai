"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { DateSelect } from "@/components/ui/DateSelect";
import { BriefcaseIcon, GraduationIcon, MailIcon, PersonIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/Segmented";
import { TextLink } from "@/components/ui/TextLink";
import { signUp } from "@/lib/auth-actions";
import {
  type AccountInput,
  aboutSchema,
  accountSchema,
  type OccupationKind,
} from "@/lib/domain/auth";
import { slideFrom, useDirection } from "@/lib/hooks/use-direction";
import { springs } from "@/lib/motion";
import { AuthForm, useAuthForm } from "./AuthForm";
import { AuthHeader } from "./AuthHeader";
import { Field, TextField } from "./Field";
import { PasswordField } from "./PasswordField";
import { SubmitButton } from "./SubmitButton";

const OCCUPATION = {
  study: { label: "What do you study?", example: "Computer Science", Icon: GraduationIcon },
  work: { label: "What do you do?", example: "Product designer", Icon: BriefcaseIcon },
} as const;

/** Sign-up in two steps. Both stay on the page, so going back finds everything as it was. */
export function SignUpForm() {
  const [account, setAccount] = useState<AccountInput | null>(null);
  const [step, setStep] = useState<0 | 1>(0);
  const [kind, setKind] = useState<OccupationKind>("study");
  const direction = useDirection(step);
  const steps = useRef<HTMLDivElement>(null);

  const accountForm = useAuthForm(accountSchema, (values) => {
    setAccount(values);
    setStep(1);
  });
  const aboutForm = useAuthForm(aboutSchema, async (values) => {
    if (!account) return {};
    const errors = await signUp({ ...account, ...values });
    if (!errors.email) return errors;
    accountForm.setErrors({
      email: (
        <>
          {errors.email} <TextLink href="/signin">Sign in instead</TextLink>
        </>
      ),
    });
    setStep(0);
    return {};
  });

  // The step just left took the focus with it.
  useEffect(() => {
    if (direction === 0) return;
    const shown = steps.current?.querySelector(":scope > div:not([hidden])");
    // Sent back because of an error: the form has focused that field.
    if (shown?.querySelector("[data-invalid]")) return;
    shown?.querySelector<HTMLElement>("input:not([type=hidden]), select")?.focus();
  }, [step, direction]);

  const { label, example, Icon } = OCCUPATION[kind];

  return (
    <div ref={steps}>
      <StepDots step={step} />
      <div hidden={step !== 0} {...slideFrom(direction)}>
        <AuthHeader title="Create your account">
          Your board, plans and reminders, on every device.
        </AuthHeader>
        <AuthForm form={accountForm}>
          <TextField
            label="Full name"
            name="name"
            autoComplete="name"
            icon={<PersonIcon className="size-4" />}
          />
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            icon={<MailIcon className="size-4" />}
          />
          <PasswordField isNew checklist />
          <SubmitButton>Continue</SubmitButton>
        </AuthForm>
      </div>
      <div hidden={step !== 1} {...slideFrom(direction)}>
        <AuthHeader title="A little about you">
          Last step, then it&apos;s straight to your board.
        </AuthHeader>
        <AuthForm form={aboutForm}>
          <Field label="Date of birth" name="birthDate">
            {(control, labelId) => <DateSelect name="birthDate" labelId={labelId} {...control} />}
          </Field>
          <div>
            <Segmented
              label="Study or work"
              value={kind}
              size="md"
              options={[
                { value: "study", label: "Study", icon: <GraduationIcon className="size-4" /> },
                { value: "work", label: "Work", icon: <BriefcaseIcon className="size-4" /> },
              ]}
              onChange={setKind}
            />
            <input type="hidden" name="occupationKind" value={kind} />
          </div>
          <TextField
            label={label}
            name="occupation"
            placeholder={example}
            icon={<Icon className="size-4" />}
          />
          <SubmitButton>Create account</SubmitButton>
          <Button variant="ghost" className="w-full" onClick={() => setStep(0)}>
            Back
          </Button>
        </AuthForm>
      </div>
    </div>
  );
}

/** One dot per step, with a brass marker that glides to the current one. */
function StepDots({ step }: Readonly<{ step: 0 | 1 }>) {
  return (
    <p className="relative mt-8 -mb-4 flex gap-2">
      <span className="sr-only">Step {step + 1} of 2</span>
      <span aria-hidden className="h-1.5 w-6 rounded-full bg-sunken" />
      <span aria-hidden className="h-1.5 w-6 rounded-full bg-sunken" />
      <motion.span
        aria-hidden
        initial={false}
        animate={{ x: `${step * 2}rem` }}
        transition={springs.drawer}
        className="absolute h-1.5 w-6 rounded-full bg-nav-accent"
      />
    </p>
  );
}
