import React from 'react';
import PageLayout from '../components/common/PageLayout';
import { Box } from '@mui/material';
import InfoCard from '../components/common/InfoCard';
import InsightsIcon from '@mui/icons-material/Insights';
import ArchitectureIcon from '@mui/icons-material/HubOutlined';
import SecurityIcon from '@mui/icons-material/SecurityOutlined';

const AboutPage: React.FC = () => {
  return (
    <PageLayout
      title="About Pii.link"
      subtitle="A focused workspace for independent professionals to keep clients, work, and billing in one place."
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', mx: -2 }}>
        <Box sx={{ width: { xs: '100%', md: '60%' }, px: 2, mb: 4 }}>
          <InfoCard title="Our Mission" description="Help you stay organized and get paid, without overhead or busywork. Pii.link emphasizes clarity over complexity." icon={<InsightsIcon />} />
        </Box>
        <Box sx={{ width: { xs: '100%', md: '40%' }, px: 2, mb: 4 }}>
          <InfoCard title="Architecture" description="Built on Next.js and Firebase with a clean, component‑based UI and progressive enhancement for security and reliability." icon={<ArchitectureIcon />} />
        </Box>
        <Box sx={{ width: { xs: '100%', md: '60%' }, px: 2, mb: 4 }}>
          <InfoCard title="Security" description="Defense‑in‑depth: TLS, encrypted‑at‑rest data, and optional client‑side encryption with keys managed by Cloud KMS." icon={<SecurityIcon />} />
        </Box>
      </Box>
    </PageLayout>
  );
};

export default AboutPage;


