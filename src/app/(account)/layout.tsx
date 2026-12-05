import { AppShell } from "@/components/shell/AppShell";

export default function AccountLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
