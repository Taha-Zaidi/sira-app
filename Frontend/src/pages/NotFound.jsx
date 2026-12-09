import { Link } from 'react-router-dom'
import { HiOutlineMap } from 'react-icons/hi2'
import { EmptyState } from '../components/ui'

export default function NotFound() {
  return (
    <div className="panel">
      <EmptyState
        icon={HiOutlineMap}
        title="This page does not exist"
        description="The link may be old, or you may not have access to it."
        action={<Link to="/dashboard" className="btn btn-primary">Go to dashboard</Link>}
      />
    </div>
  )
}
