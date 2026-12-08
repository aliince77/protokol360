import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InstitutionFormDialog } from "../institution-form-dialog";
import type { Institution } from "@/services/institutions";

function TestHarness({
  editingInstitution = null,
}: {
  editingInstitution?: Institution | null;
}) {
  const [name, setName] = useState(editingInstitution?.name ?? "");
  const [shortName, setShortName] = useState(editingInstitution?.short_name ?? "");
  const [email, setEmail] = useState(editingInstitution?.email ?? "");
  const [phone, setPhone] = useState(editingInstitution?.phone ?? "");
  const [landline1, setLandline1] = useState(editingInstitution?.landline_1 ?? "");
  const [landline2, setLandline2] = useState(editingInstitution?.landline_2 ?? "");
  const [address, setAddress] = useState(editingInstitution?.address ?? "");
  const [managerFirstName, setManagerFirstName] = useState(
    editingInstitution?.manager_first_name ?? ""
  );
  const [managerLastName, setManagerLastName] = useState(
    editingInstitution?.manager_last_name ?? ""
  );
  const [managerTitle, setManagerTitle] = useState(
    editingInstitution?.manager_title ?? ""
  );
  const [managerPhone, setManagerPhone] = useState(
    editingInstitution?.manager_phone ?? ""
  );
  const [managerEmail, setManagerEmail] = useState(
    editingInstitution?.manager_email ?? ""
  );
  const [managerPassword, setManagerPassword] = useState("");
  const [sysadminFirstName, setSysadminFirstName] = useState("");
  const [sysadminLastName, setSysadminLastName] = useState("");
  const [sysadminTitle, setSysadminTitle] = useState("");
  const [sysadminPhone, setSysadminPhone] = useState("");
  const [sysadminEmail, setSysadminEmail] = useState("");

  return (
    <InstitutionFormDialog
      open
      onOpenChange={vi.fn()}
      editingInstitution={editingInstitution}
      isSaving={false}
      formError=""
      onSubmit={(e) => e.preventDefault()}
      name={name}
      setName={setName}
      shortName={shortName}
      setShortName={setShortName}
      email={email}
      setEmail={setEmail}
      phone={phone}
      setPhone={setPhone}
      landline1={landline1}
      setLandline1={setLandline1}
      landline2={landline2}
      setLandline2={setLandline2}
      address={address}
      setAddress={setAddress}
      managerFirstName={managerFirstName}
      setManagerFirstName={setManagerFirstName}
      managerLastName={managerLastName}
      setManagerLastName={setManagerLastName}
      managerTitle={managerTitle}
      setManagerTitle={setManagerTitle}
      managerPhone={managerPhone}
      setManagerPhone={setManagerPhone}
      managerEmail={managerEmail}
      setManagerEmail={setManagerEmail}
      managerPassword={managerPassword}
      setManagerPassword={setManagerPassword}
      sysadminFirstName={sysadminFirstName}
      setSysadminFirstName={setSysadminFirstName}
      sysadminLastName={sysadminLastName}
      setSysadminLastName={setSysadminLastName}
      sysadminTitle={sysadminTitle}
      setSysadminTitle={setSysadminTitle}
      sysadminPhone={sysadminPhone}
      setSysadminPhone={setSysadminPhone}
      sysadminEmail={sysadminEmail}
      setSysadminEmail={setSysadminEmail}
    />
  );
}

describe("InstitutionFormDialog", () => {
  it("renders GSM, two landlines, and dynamically formats typed phone numbers", () => {
    render(<TestHarness />);

    expect(screen.getByText("Yeni Kurum Ekle")).toBeInTheDocument();
    expect(screen.getByLabelText("GSM")).toBeInTheDocument();
    expect(screen.getByLabelText("Sabit Hat 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Sabit Hat 2")).toBeInTheDocument();

    const gsmInput = screen.getByLabelText("GSM") as HTMLInputElement;
    fireEvent.change(gsmInput, { target: { value: "05321234567" } });
    expect(gsmInput.value).toBe("0 (532) 123 45 67");

    const landlineInput = screen.getByLabelText("Sabit Hat 1") as HTMLInputElement;
    fireEvent.change(landlineInput, { target: { value: "02522141422" } });
    expect(landlineInput.value).toBe("0 (252) 214 14 22");
  });

  it("renders edit mode with required manager fields and Güncelle button", () => {
    const existing: Institution = {
      id: 1,
      name: "MENTEŞE KAYMAKAMLIĞI",
      short_name: "Menteşe",
      phone: "0 (532) 123 45 67",
      landline_1: "0 (252) 214 14 22",
      landline_2: "",
      email: "mentese@example.gov.tr",
      address: "Muğla",
      manager_first_name: "Ahmet",
      manager_last_name: "YILMAZ",
      manager_title: "Kaymakam",
      manager_phone: "0 (533) 111 22 33",
      manager_email: "ahmet@example.gov.tr",
      sysadmin_first_name: "",
      sysadmin_last_name: "",
      sysadmin_title: "",
      sysadmin_phone: "",
      sysadmin_email: "",
      is_active: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };

    render(<TestHarness editingInstitution={existing} />);

    expect(screen.getByText("Kurumu Düzenle")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Güncelle" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("ahmet@example.gov.tr")).toBeRequired();
    expect(screen.queryByLabelText(/Geçici Şifre/)).not.toBeInTheDocument();
  });
});
