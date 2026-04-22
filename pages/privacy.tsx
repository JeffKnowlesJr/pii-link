import React from 'react';
import { Typography, Box } from '@mui/material';
import PageLayout from '../components/common/PageLayout';
import InfoCard from '../components/common/InfoCard';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';

const PrivacyPage: React.FC = () => {
  return (
    <PageLayout title="Privacy Policy" subtitle="Your data, handled with care">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', mx: -2 }}>
        <Box sx={{ width: { xs: '100%', md: '60%' }, px: 2, mb: 4 }}>
          <InfoCard
            title="Your Data"
            description="We collect only what&apos;s needed to operate your workspace (accounts, clients, work records). We do not sell or share your data with third parties."
            icon={<ShieldOutlinedIcon />}
          />
        </Box>

        <Box sx={{ width: { xs: '100%', md: '40%' }, px: 2, mb: 4 }}>
          <InfoCard
            title="Data Security"
            description="HTTPS/TLS for data in transit. Firebase platform encryption at rest. Your data is protected by Firebase&apos;s security infrastructure."
            icon={<LockOutlinedIcon />}
          />
        </Box>

        <Box sx={{ width: { xs: '100%', md: '60%' }, px: 2, mb: 4 }}>
          <InfoCard
            title="Authentication & Access"
            description="Secure authentication via Firebase Auth. Role-based access control ensures users only see their authorized data. Multi-tenant data isolation."
            icon={<KeyOutlinedIcon />}
          />
        </Box>

        <Box sx={{ width: { xs: '100%', md: '40%' }, px: 2, mb: 4 }}>
          <InfoCard
            title="Access Controls"
            description="Viewer (public pages only), Client Viewer (read-only portal), Tenant User (manage own data). Super admins grant roles." 
            icon={<VerifiedUserOutlinedIcon />}
          />
        </Box>

        <Box sx={{ width: '100%', px: 2 }}>
          <Typography variant="body2" color="text.secondary">
            Your data is secured using Firebase&apos;s built-in security features and role-based access control. For questions or requests about your data, contact support.
          </Typography>
        </Box>
      </Box>
    </PageLayout>
  );
};

export default PrivacyPage;


