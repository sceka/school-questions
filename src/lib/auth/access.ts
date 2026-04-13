import { redirect } from "next/navigation";

import { UserRole } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth/session";

export function getDefaultRouteForRole(role: UserRole) {
  switch (role) {
    case UserRole.STUDENT:
      return "/student";
    case UserRole.GUARDIAN:
      return "/guardian";
    case UserRole.CONTENT_ADMIN:
    case UserRole.SUPER_ADMIN:
      return "/admin/content";
    default:
      return "/";
  }
}

export async function requireUser(allowedRoles?: UserRole[]) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect(getDefaultRouteForRole(user.role));
  }

  return user;
}
