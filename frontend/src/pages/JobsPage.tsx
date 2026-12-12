import { useQuery } from '@tanstack/react-query';
import { FolderOpen, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getJob, getJobs, getPreview } from '../api';
import { LayoutIcon } from '../editor/LayoutIcon';
import { SlabModel } from './SlabModel';
import { layouts } from '../editor/types';
import { PrintQuoteButton } from '../print/PrintQuoteButton';

export function JobsPage() {
  const { data: jobs, error, isPending } = useQuery({ queryKey: ['jobs'], queryFn: getJobs });
  return <main className="page-width subpage">
    <div className="subpage-heading"><div><h1>Saved quotes</h1><p>Open a customer job to revisit its countertop plan and estimate.{import.meta.env.MODE === 'hosted' && ' Quotes are saved in this browser.'}</p></div>
      <Link to="/jobs/new" className="button primary"><Plus size={18} /> New quote</Link>
    </div>
    {isPending && <p className="muted" role="status">Loading jobs…</p>}
    {error && <p className="notice error" role="alert">{error.message}</p>}
    {jobs?.length === 0 && <div className="empty-panel"><FolderOpen size={32} /><h2>No saved quotes</h2><Link to="/jobs/new" className="button secondary">Start a quote</Link></div>}
    {!!jobs?.length && <div className="jobs-list">
      {jobs.map(job => <article className="saved-job" key={job.id}>
        <Link to={'/jobs/' + job.id} className="saved-job-link">
          <span className="layout-thumb">{job.design
            ? <SlabModel shape={job.design.shape} material={job.design.material} />
            : <LayoutIcon shape="l" />}</span>
          <span className="saved-job-details"><strong>{job.customerName}</strong><small>{job.design ? layouts.find(item => item.id === job.design?.shape)?.name + ' · ' + job.material : job.material + ' · Starter job'}</small></span>
        </Link>
        <div className="saved-job-actions">
          <time dateTime={job.createdDate}>{new Date(job.createdDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</time>
          <PrintQuoteButton
            label={'Print quote for ' + job.customerName}
            disabled={!job.design}
            disabledReason="Save a measured plan for this starter job before printing."
            load={async () => {
              const latest = await getJob(job.id);
              if (!latest.design) throw new Error('Save a measured plan before printing this job.');
              const preview = await getPreview(latest.design);
              return { name: latest.customerName, id: latest.id, createdDate: latest.createdDate, design: latest.design, preview };
            }}
          />
        </div>
      </article>)}
    </div>}
  </main>;
}
