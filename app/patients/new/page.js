"use client";
import Shell from "@/components/Shell";
import PatientForm from "@/components/PatientForm";

export default function NewPatient() {
  return (
    <Shell>
      <div className="page-head"><h1>Register new patient</h1></div>
      <PatientForm />
    </Shell>
  );
}
