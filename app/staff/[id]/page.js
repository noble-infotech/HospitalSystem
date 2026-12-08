"use client";
import { isAdmin as isAdminRule } from "@/lib/rules";
import { useParams } from "next/navigation";
import Link from "next/link";
import Shell from "@/components/Shell";
import StaffForm from "@/components/StaffForm";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";

function Edit() {
  const { id } = useParams();
  const { data, error, reload } = useApi(`staff/${id}`);
  if (!data) return <Loading error={error} />;
  return <><div className="page-head"><h1>Edit {data.staff.first_name} {data.staff.last_name}</h1><Link className="btn" href="/staff">Back</Link></div><StaffForm record={data} reload={reload} /></>;
}

export default function EditStaff() {
  return <Shell allow={isAdminRule}><Edit /></Shell>;
}
