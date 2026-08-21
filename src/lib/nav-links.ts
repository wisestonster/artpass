export type NavVisibility = "always" | "user" | "registrar";

export interface NavLink {
  href: string;
  label: string;
  visibility: NavVisibility;
}

export const NAV_LINKS: NavLink[] = [
  { href: "/artworks", label: "작품 목록", visibility: "always" },
  { href: "/verify", label: "공개 검증", visibility: "always" },
  { href: "/dashboard", label: "대시보드", visibility: "user" },
  { href: "/register/new", label: "작품 등록", visibility: "user" },
  { href: "/admin", label: "관리자 콘솔", visibility: "registrar" },
  { href: "/about", label: "서비스소개", visibility: "always" },
  { href: "/pricing", label: "요금제", visibility: "always" },
];

export function visibleNavLinks(auth: { isLoggedIn: boolean; isRegistrar: boolean }): NavLink[] {
  return NAV_LINKS.filter((l) =>
    l.visibility === "always" ? true : l.visibility === "user" ? auth.isLoggedIn : auth.isRegistrar,
  );
}
