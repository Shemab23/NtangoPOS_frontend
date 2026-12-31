import { SiteFooter_Loading } from "@/components/home/site-footer";
import { SiteHeader_Loading } from "@/components/home/site-header";

/** Whole-page loading state for /partners and /partners/[slug]. */
export default function PartnersLoading() {
  return (
    <div className="flex min-h-dvh flex-col bg-plaster" role="status" aria-live="polite">
      <SiteHeader_Loading />
      <main id="main" className="flex-1">
        <div className="bg-enamel-900 pb-12 pt-12">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="h-3 w-28 animate-pulse rounded-full bg-plaster/10" />
            <div className="mt-4 h-12 w-4/5 max-w-2xl animate-pulse rounded-[12px] bg-plaster/15" />
            <div className="mt-3 h-4 w-2/3 max-w-xl animate-pulse rounded-full bg-plaster/10" />
            <div className="mt-7 h-14 w-full max-w-2xl animate-pulse rounded-full bg-plaster/10" />
          </div>
        </div>
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="rounded-[20px] border border-line bg-fresh-coat p-5">
              <div className="flex items-start gap-3.5">
                <div className="skeleton size-12 shrink-0 rounded-[14px]" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-5 w-3/4 rounded-full" />
                  <div className="skeleton h-3.5 w-1/2 rounded-full" />
                </div>
              </div>
              <div className="mt-4 skeleton h-3.5 w-full rounded-full" />
              <div className="mt-2 skeleton h-3.5 w-2/3 rounded-full" />
            </div>
          ))}
        </div>
      </main>
      <SiteFooter_Loading />
      <span className="sr-only">Loading partner shops</span>
    </div>
  );
}
