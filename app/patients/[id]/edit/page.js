"use client";
import { useParams } from "next/navigation";
import PatientForm from "@/components/PatientForm";
import Shell from "@/components/Shell";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";

function Load() {
  const { id } = useParams();
  const { data, error } = useApi(`patients/${id}`);
  if (!data) return <Loading error={error} />;
  const p = data.patient;
  return (
    <>
      <div className="page-head"><div><h1>Edit {p.first_name} {p.last_name}</h1><div className="muted">{p.patient_code}</div></div></div>
      <PatientForm patient={p} />
    </>
  );
}

export default function EditPatient() {
  return <Shell><Load /></Shell>;
}
