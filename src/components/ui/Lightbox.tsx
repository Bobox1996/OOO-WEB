'use client'

import { useEffect, useCallback } from 'react'
import Image from 'next/image'
import type { Image as ImageType } from '@/types'

interface LightboxProps {
  images: ImageType[]
  currentIndex: number
  onClose: () => void
  onPrev: () => void
  onNext: () => void
}

export default function Lightbox({ images, currentIndex, onClose, onPrev, onNext }: LightboxProps) {
  const currentImage = images[currentIndex]

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault() // Keep the underlying project dialog open.
      onClose()
    }
    if (e.key === 'ArrowLeft') onPrev()
    if (e.key === 'ArrowRight') onNext()
  }, [onClose, onPrev, onNext])

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'unset'
    }
  }, [handleKeyDown])

  // Preload adjacent images for smoother navigation
  useEffect(() => {
    if (images.length <= 1) return
    
    const preloadIndices = [
      (currentIndex + 1) % images.length,
      (currentIndex - 1 + images.length) % images.length
    ]
    
    preloadIndices.forEach(idx => {
      if (idx !== currentIndex) {
        const img = new window.Image()
        img.src = images[idx].url
      }
    })
  }, [currentIndex, images])

  return (
    <div className="project-lightbox fixed inset-0 z-50 bg-white flex items-center justify-center">
      {/* Close button */}
      <button
        aria-label="Close image"
        onClick={onClose}
        className="absolute top-6 right-6 p-2 hover:opacity-50 transition-opacity z-10"
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      {/* Navigation */}
      {images.length > 1 && (
        <>
          <button
            onClick={onPrev}
            className="absolute left-6 top-1/2 -translate-y-1/2 p-2 hover:opacity-50 transition-opacity"
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            onClick={onNext}
            className="absolute right-6 top-1/2 -translate-y-1/2 p-2 hover:opacity-50 transition-opacity"
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </>
      )}

      {/* Image */}
      <div className="relative w-[85vw] h-[85vh]">
        <Image
          src={currentImage.url}
          alt={currentImage.filename}
          fill
          quality={100}
          className="object-contain"
          sizes="85vw"
          priority
        />
      </div>

      {/* Counter */}
      {images.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-sm text-neutral-500 tabular-nums">
          {currentIndex + 1} / {images.length}
        </div>
      )}
    </div>
  )
}
