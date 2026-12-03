"use client";

import { getDaysInMonth } from "date-fns";
import { type ComponentProps, useState } from "react";
import { cn } from "@/lib/cn";
import { twoDigits } from "@/lib/clock";
import { useNow } from "@/lib/hooks/use-now";
import { PICKER, PICKER_GROUP } from "./TimeSelect";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const YEARS = 110;
/** Until a year is picked, February has its 29th. */
const LEAP_YEAR = 2000;

const range = (length: number) => Array.from({ length }, (_, index) => index);

/**
 * A past date as day, month and year: quicker than a calendar for a date of birth. Its form gets
 * "yyyy-MM-dd" as `name`, or "" until all three are picked.
 */
export function DateSelect({
  id,
  labelId,
  name,
  ...aria
}: Readonly<{
  /** Goes on the day, so the label leads there. */
  id: string;
  labelId: string;
  name: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}>) {
  // As the selects have them: "" until picked; months count from 0.
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const thisYear = useNow().getFullYear();

  const days = month ? getDaysInMonth(new Date(Number(year || LEAP_YEAR), Number(month))) : 31;
  // Moving from the 31st to a shorter month lands on its last day.
  const dayInMonth = day && String(Math.min(Number(day), days));
  const complete = dayInMonth && month && year;
  const value = complete
    ? `${year}-${twoDigits(Number(month) + 1)}-${twoDigits(Number(dayInMonth))}`
    : "";

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={cn(PICKER_GROUP, "h-10 w-full has-aria-invalid:border-danger")}
    >
      <input type="hidden" name={name} value={value} />
      <Picker
        id={id}
        label="Day"
        autoComplete="bday-day"
        value={dayInMonth}
        onChange={(event) => setDay(event.target.value)}
        {...aria}
      >
        {range(days).map((index) => (
          <option key={index} value={index + 1}>
            {index + 1}
          </option>
        ))}
      </Picker>
      <Picker
        label="Month"
        autoComplete="bday-month"
        value={month}
        onChange={(event) => setMonth(event.target.value)}
        {...aria}
      >
        {MONTHS.map((monthName, index) => (
          <option key={monthName} value={index}>
            {monthName}
          </option>
        ))}
      </Picker>
      <Picker
        label="Year"
        autoComplete="bday-year"
        value={year}
        onChange={(event) => setYear(event.target.value)}
        {...aria}
      >
        {range(YEARS).map((ago) => (
          <option key={ago} value={thisYear - ago}>
            {thisYear - ago}
          </option>
        ))}
      </Picker>
    </div>
  );
}

function Picker({
  label,
  value,
  children,
  ...select
}: Readonly<ComponentProps<"select"> & { label: string; value: string }>) {
  return (
    <select
      aria-label={label}
      value={value}
      className={cn(PICKER, "h-full flex-1 max-md:text-base", !value && "text-fg-muted")}
      {...select}
    >
      <option value="" disabled hidden>
        {label}
      </option>
      {children}
    </select>
  );
}
