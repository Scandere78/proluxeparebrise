import { Plus } from "lucide-react";
import Link from "next/link";
import { setOrderReady } from "@/app/actions/admin-shop";
import { ScanSearch } from "@/components/admin/home/scan-search";
import { TyreSizes, type TyreSize } from "@/components/admin/home/tyre-sizes";
import { DayCars, DeskHead, MoneyWidget, Widget, WorkList } from "@/components/admin/home/widget";
import { QuickButton } from "@/components/admin/quick-button";
import type { Counts } from "@/lib/admin/os-counts";
import { db } from "@/lib/db";
import { UNNAMED } from "@/lib/unnamed";

const SITE = "CENTRALE";
const ORDERS_SHOWN = 3;

/** La Centrale des Pneus se demande d'abord « est-ce que je l'ai en 205/55 R16 ? » : les tailles passent devant. */
export async function TyresDesk({ counts }: { counts: Counts }) {
  const [groups, orders, unnamed] = await Promise.all([
    db.product.groupBy({
      by: ["diameter", "width", "height"],
      where: { category: { site: SITE }, stock: { gt: 0 }, diameter: { not: null }, width: { not: null }, height: { not: null } },
      _sum: { stock: true },
      orderBy: [{ diameter: "asc" }, { width: "asc" }, { height: "asc" }],
    }),
    db.order.findMany({
      where: { status: "NOUVELLE" },
      orderBy: { createdAt: "asc" },
      take: ORDERS_SHOWN,
      select: { id: true, number: true, withFitting: true, customer: { select: { name: true } }, items: { select: { name: true, quantity: true } } },
    }),
    db.product.count({ where: { category: { site: SITE }, name: UNNAMED } }),
  ]);
  const sizes = groups.map(({ diameter, width, height, _sum }): TyreSize => ({ diameter: diameter!, width: width!, height: height!, stock: _sum.stock ?? 0 }));
  const work = [
    { label: "Clients à rappeler", value: counts.requests, href: "/admin/rendez-vous?statut=NOUVEAU" },
    { label: "Factures à encaisser", value: counts.unpaid, href: "/admin/factures?statut=encaisser" },
    { label: "Commandes à rembourser", value: counts.refunds, href: "/admin/commandes?statut=rembourser" },
    { label: "Articles à nommer", value: unnamed, href: `/admin/produits?q=${encodeURIComponent(UNNAMED)}` },
    { label: "Stock bas", value: counts.low, href: "/admin/produits?statut=bas&tri=stock" },
  ];

  return (
    <div className="desk-home">
      <DeskHead site={SITE}>
        <Link href="/admin/rangement/scan" className="btn btn-line max-xl:hidden">
          Scanner une rangée
        </Link>
        <Link href="/admin/factures/nouvelle" className="btn btn-line">
          Nouvelle facture
        </Link>
        <Link href="/admin/rendez-vous/nouveau" scroll={false} className="btn btn-action">
          <Plus aria-hidden className="size-5" />
          Ajouter une voiture
        </Link>
      </DeskHead>

      <div className="widget widget-scan col-span-12">
        <ScanSearch placeholder="Scannez l'étiquette d'un pneu, ou tapez une marque ou une référence" />
      </div>

      <Widget name="sizes" className="col-span-7" title="Pneus en stock" href="/admin/produits" more="Tous les produits">
        <TyreSizes sizes={sizes} />
      </Widget>

      <Widget name="day" className="col-span-5" title="Montages du jour" href="/admin/jour" more="Atelier">
        <DayCars site={SITE} max={4} empty="Aucun montage prévu aujourd'hui." />
      </Widget>

      <Widget name="orders" className="col-span-5" title="Commandes à préparer" href="/admin/commandes?statut=NOUVELLE" more="Toutes">
        <ul className="widget-list">
          {orders.map((order) => (
            <li key={order.id} className="part-line">
              <Link href={`/admin/commandes?numero=${order.number}`}>
                <b>
                  {order.customer.name}
                  {order.withFitting && ", avec montage"}
                </b>
                {order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}
              </Link>
              <QuickButton action={setOrderReady.bind(null, order.id, true)} undo={setOrderReady.bind(null, order.id, false)}>
                C&apos;est prêt
              </QuickButton>
            </li>
          ))}
          {orders.length === 0 && <li className="widget-empty">Toutes les commandes sont prêtes.</li>}
        </ul>
        {counts.newOrders > ORDERS_SHOWN && (
          <Link href="/admin/commandes?statut=NOUVELLE" className="widget-rest">
            Voir les {counts.newOrders} commandes
          </Link>
        )}
      </Widget>

      <Widget name="work" className="col-span-3" title="À faire">
        <WorkList work={work} />
      </Widget>
      <MoneyWidget site={SITE} className="col-span-4" />
    </div>
  );
}
