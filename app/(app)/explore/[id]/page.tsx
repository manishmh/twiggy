import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getServerAccount } from "@/lib/server-session";
import { getMenu } from "@/lib/commerce";
import MenuClient from "@/components/menu-client";

export default async function RestaurantPage({ params }: { params: Promise<{ id: string }> }) {
  const account = await getServerAccount();
  if (!account) redirect("/login?from=/explore");
  const { id } = await params;

  const [menu, header, profile] = await Promise.all([
    getMenu(account.userId, id),
    prisma.restaurant.findUnique({
      where: { id },
      select: { id: true, name: true, city: true, cuisine: true, rating: true, priceBand: true, isOpen: true },
    }),
    prisma.evalUser.findUniqueOrThrow({
      where: { id: account.userId },
      select: { diet: true, allergens: true },
    }),
  ]);
  if (!menu.ok || !header) notFound();

  return (
    <MenuClient
      header={header}
      dishes={menu.data.dishes}
      diet={profile.diet}
      userAllergens={profile.allergens}
    />
  );
}
