import React from 'react';
import { Box } from '@mui/material';
import PageLayout from '../components/common/PageLayout';
import InfoCard from '../components/common/InfoCard';
import MailOutlineIcon from '@mui/icons-material/MailOutline';

const ContactPage: React.FC = () => {
  return (
    <PageLayout title="Contact" subtitle="We'd love to hear from you">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', mx: -2 }}>
        <Box sx={{ width: { xs: '100%', md: '50%' }, px: 2, mb: 4 }}>
          <InfoCard
            title="Support"
            description="For feedback or support, email us at hello@jkjrdev.com."
            icon={<MailOutlineIcon />}
          />
        </Box>
      </Box>
    </PageLayout>
  );
};

export default ContactPage;


