import { UserRole } from "@/generated/prisma/enums";

export type NavItem = {
  href: string;
  label: string;
  active?: boolean;
};

export function buildAppNav(role: UserRole, currentHref: string): NavItem[] {
  const itemsByRole: Record<UserRole, NavItem[]> = {
    [UserRole.STUDENT]: [
      { href: "/student", label: "Dashboard" },
      { href: "/student/practice", label: "Zadaci" },
      { href: "/settings", label: "Settings" },
    ],
    [UserRole.GUARDIAN]: [
      { href: "/guardian", label: "Guardian" },
      { href: "/settings", label: "Settings" },
    ],
    [UserRole.CONTENT_ADMIN]: [
      { href: "/admin/content", label: "Content" },
      { href: "/settings", label: "Settings" },
    ],
    [UserRole.SUPER_ADMIN]: [
      { href: "/admin/content", label: "Content" },
      { href: "/guardian", label: "Guardian" },
      { href: "/settings", label: "Settings" },
    ],
  };

  return itemsByRole[role].map((item) => ({
    ...item,
    active: item.href === currentHref,
  }));
}
