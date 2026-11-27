import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export default function PdfPage({ url, pageNumber }) {
  const holderRef = useRef(null)
  const canvasRef = useRef(null)
  const [holderWidth, setHolderWidth] = useState(0)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    const holder = holderRef.current
    if (!holder) return undefined
    const observer = new ResizeObserver(([entry]) => setHolderWidth(entry.contentRect.width))
    observer.observe(holder)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!url || !holderWidth || !canvasRef.current) return undefined
    let cancelled = false
    let loadingTask
    let renderTask
    setStatus('loading')
    setError('')

    async function renderPage() {
      try {
        loadingTask = getDocument({ url })
        const pdf = await loadingTask.promise
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return
        const baseViewport = page.getViewport({ scale: 1 })
        const scale = Math.min(1.6, Math.max(0.45, (holderWidth - 32) / baseViewport.width))
        const viewport = page.getViewport({ scale })
        const outputScale = Math.min(window.devicePixelRatio || 1, 2)
        const canvas = canvasRef.current
        const context = canvas.getContext('2d')
        canvas.width = Math.ceil(viewport.width * outputScale)
        canvas.height = Math.ceil(viewport.height * outputScale)
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        context.setTransform(outputScale, 0, 0, outputScale, 0, 0)
        renderTask = page.render({ canvasContext: context, viewport })
        await renderTask.promise
        if (!cancelled) setStatus('ready')
      } catch (cause) {
        if (!cancelled && cause?.name !== 'RenderingCancelledException') {
          setError('This PDF could not be previewed in the document viewer. You can still use its extracted text for questions.')
          setStatus('error')
        }
      }
    }

    renderPage()
    return () => {
      cancelled = true
      renderTask?.cancel()
      loadingTask?.destroy()
    }
  }, [url, pageNumber, holderWidth])

  return (
    <div className="pdf-page-holder" ref={holderRef}>
      {status === 'loading' && <div className="pdf-loading" role="status"><span className="spinner"/> Rendering page {pageNumber}…</div>}
      {status === 'error' && <div className="pdf-render-error" role="alert">{error}</div>}
      <canvas ref={canvasRef} className="pdf-page-image" role="img" aria-label={`PDF page ${pageNumber}`} style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}/>
    </div>
  )
}
