import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import ApplyPage, { applySchema } from "../pages/ApplyPage";

describe("application form validation", () => {
  it("shows errors for empty required fields", async () => {
    render(
      <MemoryRouter>
        <ApplyPage />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("button", { name: /submit application/i }));
    expect(await screen.findByText("Enter your full name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Select your highest qualification.")).toBeInTheDocument();
    expect(screen.getByText("Attach your resume as a PDF.")).toBeInTheDocument();
  });

  it("normalises phone numbers and rejects bad ones", () => {
    const base = {
      full_name: "Asha Verma",
      email: "asha@example.com",
      qualification: "bachelors",
      skills: "Python",
      experience_years: "2",
    };
    const ok = applySchema.omit({ resume: true }).safeParse({ ...base, phone: "+91 98765 43210" });
    expect(ok.success && ok.data.phone).toBe("+919876543210");
    const bad = applySchema.omit({ resume: true }).safeParse({ ...base, phone: "123" });
    expect(bad.success).toBe(false);
  });

  it("rejects negative experience", () => {
    const r = applySchema.shape.experience_years.safeParse("-1");
    expect(r.success).toBe(false);
  });
});
