'use client'

import { useCallback, useState } from 'react'
import type { ImageProps } from 'next/image'
import PortfolioImage from './PortfolioImage'

// Native lazy loading starts many images ahead of both the horizontal game
// strip and the gallery. Keep the network free for opening a project.
const show = new WeakMap<Element, () => void>()
let observer: IntersectionObserver | undefined

export default function ArchiveImage(props: ImageProps) {
  const [visible, setVisible] = useState(false)
  const watch = useCallback((element: HTMLSpanElement | null) => {
    if (!element) return
    if (!('IntersectionObserver' in window)) {
      setVisible(true)
      return
    }
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) show.get(entry.target)?.()
      }
    }, { rootMargin: '80px' })
    show.set(element, () => setVisible(true))
    observer.observe(element)
    return () => {
      observer?.unobserve(element)
      show.delete(element)
    }
  }, [])

  const image = <PortfolioImage {...props} fetchPriority="low" />
  if (visible) return image
  return <span className="archive-placeholder" ref={watch}>
    <noscript>{image}</noscript>
  </span>
}
