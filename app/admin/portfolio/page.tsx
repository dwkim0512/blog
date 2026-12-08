"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { AdminSidebar } from "@/components/admin-sidebar"
import { Header } from "@/components/header"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getApiBaseUrl } from "@/lib/api-client"

export default function PortfolioManagementPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [published, setPublished] = useState(false)

  useEffect(() => {
    let active = true
    async function checkAccess() {
      try {
        const response = await fetch(`${getApiBaseUrl()}/api/auth/check`, { credentials: "include" })
        const authorized = response.ok && (await response.json()).authenticated
        if (!active) return
        if (authorized) setIsLoggedIn(true)
        else router.replace("/")
      } catch {
        if (active) router.replace("/")
      }
    }
    checkAccess()
    return () => { active = false }
  }, [router])

  async function publish() {
    if (!file || busy) return
    if (!file.name.toLowerCase().endsWith(".pdf") || !file.size || file.size > 10 * 1024 * 1024) {
      setMessage("10MB 이하의 비어 있지 않은 PDF 파일을 선택하세요.")
      return
    }
    setBusy(true)
    setMessage("")
    try {
      const body = new FormData()
      body.append("file", file)
      const response = await fetch(`${getApiBaseUrl()}/api/admin/portfolio`, {
        method: "PUT", credentials: "include", body,
      })
      if (!response.ok) {
        const error = await response.json().catch(() => null)
        setMessage(error?.error || "게시하지 못했습니다. 다시 시도하세요.")
        return
      }
      const result = await response.json()
      setMessage(`${result.filename} · ${result.pageCount}페이지를 게시했습니다.`)
      setPublished(true)
      setFile(null)
      if (input.current) input.current.value = ""
    } catch {
      setMessage("게시 결과를 확인할 수 없습니다. 연결 상태를 확인하세요.")
    } finally {
      setBusy(false)
    }
  }

  if (!isLoggedIn) return <Header />

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="mx-auto grid max-w-7xl gap-8 px-4 py-8 lg:grid-cols-5">
        <aside><AdminSidebar /></aside>
        <section className="space-y-6 lg:col-span-4">
          <h1 className="text-3xl font-bold text-gray-900">포트폴리오 관리</h1>
          <Card>
            <CardContent className="space-y-4 p-6">
              <Label htmlFor="portfolio-file">포트폴리오 PDF</Label>
              <p className="text-sm text-gray-600">최대 10MB까지 업로드할 수 있습니다. 게시하면 기존 PDF를 교체합니다.</p>
              <Input ref={input} id="portfolio-file" type="file" accept=".pdf,application/pdf" disabled={busy} className="hidden"
                onChange={event => {
                  setFile(event.target.files?.[0] ?? null)
                  setMessage("")
                }} />
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>PDF 파일 선택</Button>
                <span className="break-all text-sm text-gray-600">{file?.name || "선택한 파일이 없습니다."}</span>
              </div>
              <Button onClick={publish} disabled={!file || busy}>{busy ? "게시 중…" : "게시"}</Button>
              <p role="status" className="text-sm">{message}</p>
              {published && <a className="text-sm underline" href={`${getApiBaseUrl()}/api/portfolio/pdf`} target="_blank" rel="noreferrer">게시된 PDF 열기</a>}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  )
}
