import { ViewTransition, type ReactNode } from "react";

const bookingMotion = {
  "booking-forward": "booking-forward",
  "booking-back": "booking-back",
  default: "none",
};

export function BookingPageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={bookingMotion} exit={bookingMotion} default="none">
      {children}
    </ViewTransition>
  );
}
