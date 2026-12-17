import AppPicker from '@/components/AppPicker'
import StudioLogo from '@/components/layout/StudioLogo'
import styles from '@/components/AppPicker.module.css'

export default function AppsPage() {
  return (
    <main className={styles.page}>
      <header>
        <a href="/works" aria-label="Back to Works"><StudioLogo /></a>
        <a href="/works">← Works</a>
      </header>
      <section>
        <h1>Studio Apps</h1>
        <AppPicker />
      </section>
    </main>
  )
}
