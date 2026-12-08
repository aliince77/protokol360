import React, { useState } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserCreateDialog } from "../user-dialogs";
import { APPLICATION_ROLES, type ApplicationRole } from "@/lib/rbac";

function CreateHarness({ isSystemAdmin }: { isSystemAdmin: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState<ApplicationRole>("Kurum Yöneticisi");
  const [institutionId, setInstitutionId] = useState("");

  const createAvailableRoles: ApplicationRole[] = isSystemAdmin
    ? ["Kurum Yöneticisi", "Kurum Sistem Admini"]
    : APPLICATION_ROLES.filter((item) => item !== "Sistem Yöneticisi");

  return (
    <UserCreateDialog
      open
      onOpenChange={vi.fn()}
      isSaving={false}
      error=""
      onSubmit={(e) => e.preventDefault()}
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      firstName={firstName}
      setFirstName={setFirstName}
      lastName={lastName}
      setLastName={setLastName}
      effectiveRole={role}
      setRole={setRole}
      institutionId={institutionId}
      setInstitutionId={setInstitutionId}
      isSystemAdmin={isSystemAdmin}
      createAvailableRoles={createAvailableRoles}
      institutions={[]}
      onInstitutionCreated={vi.fn()}
      isApplicationRole={(v): v is ApplicationRole =>
        (APPLICATION_ROLES as readonly string[]).includes(v)
      }
    />
  );
}

describe("UserCreateDialog", () => {
  it("restricts system admin role choices to Kurum Yöneticisi and Kurum Sistem Admini", () => {
    render(<CreateHarness isSystemAdmin />);

    expect(
      screen.getByText(
        "Sistem yöneticisi yalnızca Kurum Yöneticisi veya Kurum Sistem Admini ekleyebilir."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Kurum Yöneticisi" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Kurum Sistem Admini" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Görüntüleyici" })
    ).not.toBeInTheDocument();
  });

  it("allows institution admin roles to create operational staff roles", () => {
    render(<CreateHarness isSystemAdmin={false} />);

    expect(
      screen.getByRole("option", { name: "Görüntüleyici" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Kurum Sistem Admini" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "Sistem Yöneticisi" })
    ).not.toBeInTheDocument();
  });
});
