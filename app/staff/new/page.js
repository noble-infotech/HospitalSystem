"use client";
import { isAdmin as isAdminRule } from "@/lib/rules";
import Link from "next/link";
import Shell from "@/components/Shell";
import StaffForm from "@/components/StaffForm";

export default function NewStaff() {
  return <Shell allow={isAdminRule}><div className="page-head"><h1>Add staff member</h1><Link className="btn" href="/staff">Back</Link></div><StaffForm /></Shell>;
}
