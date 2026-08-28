import { Navigate } from "react-router-dom";

export default function EmployeeAttendance() {
  return <Navigate to="/app/clock?tab=history" replace />;
}
