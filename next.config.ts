import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 로컬 dev 서버를 외부 도메인(터널/포워딩)으로 접속할 때 정적 자산·HMR CORS 차단을 해제.
  allowedDevOrigins: ["jervis.viewdns.net", "artblock.eldi.co.kr"],
};

export default nextConfig;
