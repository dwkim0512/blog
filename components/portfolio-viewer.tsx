"use client"

import { useEffect, useRef, useState } from "react"
import type { PDFDocumentProxy } from "pdfjs-dist"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Header } from "@/components/header"
import { getApiBaseUrl } from "@/lib/api-client"

export function PortfolioViewer({ fallback }: { fallback: React.ReactNode }) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(1)
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState("")
  const [rendering, setRendering] = useState(true)
  const area = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    let task: ReturnType<typeof import("pdfjs-dist").getDocument> | undefined
    async function load() {
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/portfolio/pdf`, { cache: "no-store", signal: controller.signal })
        if (response.status === 404) { setMissing(true); return }
        if (!response.ok) throw new Error()
        const data = new Uint8Array(await response.arrayBuffer())
        const pdfjs = await import("pdfjs-dist")
        if (controller.signal.aborted) return
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
        task = pdfjs.getDocument({ data })
        const pdf = await task.promise
        if (!controller.signal.aborted) setDocument(pdf)
      } catch {
        if (!controller.signal.aborted) setError("포트폴리오를 불러오지 못했습니다. 잠시 후 다시 시도하세요.")
      }
    }
    load()
    return () => { controller.abort(); void task?.destroy() }
  }, [])

  useEffect(() => {
    if (!document || !area.current || !canvas.current) return
    const container = area.current
    const target = canvas.current
    let cancelled = false
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | undefined
    let sequence = 0
    async function render() {
      const request = ++sequence
      task?.cancel()
      setRendering(true)
      try {
        const pdfPage = await document!.getPage(page)
        if (cancelled || request !== sequence) return
        const viewport = pdfPage.getViewport({ scale: 1 })
        const scale = Math.min(container.clientWidth / viewport.width, container.clientHeight / viewport.height)
        if (scale <= 0) return
        const fitted = pdfPage.getViewport({ scale })
        const ratio = Math.min(window.devicePixelRatio || 1, 2)
        target.width = Math.floor(fitted.width * ratio)
        target.height = Math.floor(fitted.height * ratio)
        target.style.width = `${fitted.width}px`
        target.style.height = `${fitted.height}px`
        task = pdfPage.render({ canvas: target, viewport: fitted, transform: [ratio, 0, 0, ratio, 0, 0] })
        await task.promise
        if (!cancelled && request === sequence) setRendering(false)
      } catch (failure) {
        if (!cancelled && request === sequence && (failure as Error).name !== "RenderingCancelledException") {
          setError("페이지를 표시하지 못했습니다. 새로고침해 주세요.")
        }
      }
    }
    const observer = new ResizeObserver(() => { void render() })
    observer.observe(container)
    return () => { cancelled = true; observer.disconnect(); task?.cancel() }
  }, [document, page])

  useEffect(() => {
    if (!document) return
    function navigate(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable=true]")) return
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        setPage(value => Math.max(1, value - 1))
      }
      if (event.key === "ArrowRight") {
        event.preventDefault()
        setPage(value => Math.min(document!.numPages, value + 1))
      }
    }
    window.addEventListener("keydown", navigate)
    return () => window.removeEventListener("keydown", navigate)
  }, [document])

  if (missing) return fallback

  return (
    <div className="bg-gray-100">
      <Header />
      <main className="flex h-[calc(100dvh-72px)] flex-col" aria-label="포트폴리오 PDF">
        <div ref={area} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
          <canvas ref={canvas} className={rendering ? "invisible" : "shadow-sm"} role="img" aria-label={`포트폴리오 ${page}페이지`} />
          {(error || rendering) && <p role="status" className="absolute px-6 text-center text-sm text-gray-600">{error || "포트폴리오를 불러오는 중…"}</p>}
        </div>
        <nav aria-label="PDF 페이지 이동" className="flex shrink-0 items-center justify-center gap-6 border-t bg-white px-4 py-3">
          <Button variant="outline" size="icon" aria-label="이전 페이지" disabled={!document || page === 1} onClick={() => setPage(value => value - 1)}><ChevronLeft /></Button>
          <span className="min-w-16 text-center text-sm tabular-nums" aria-live="polite">{document ? `${page} / ${document.numPages}` : "—"}</span>
          <Button variant="outline" size="icon" aria-label="다음 페이지" disabled={!document || page === document.numPages} onClick={() => setPage(value => value + 1)}><ChevronRight /></Button>
        </nav>
      </main>
    </div>
  )
}
