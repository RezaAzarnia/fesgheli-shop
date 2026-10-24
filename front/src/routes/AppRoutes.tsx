import { Route, Routes } from 'react-router'
import { StoreLayout } from '../components/layout/StoreLayout'
import { HomePage } from '../pages/HomePage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route index element={<HomePage />} />
      </Route>
    </Routes>
  )
}
