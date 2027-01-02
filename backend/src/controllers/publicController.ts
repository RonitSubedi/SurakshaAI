import { Request, Response } from 'express';

export function getPublicEmergencyInfo(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      notice:
        'Public emergency reference contacts are accessible to all users, including guests and pending accounts.',
      emergencyContacts: [
        {
          id: 'disaster-helpline',
          service: 'Disaster helpline',
          number: '1234',
          description:
            'Report a disaster or ask for rescue. Free, 24 hours. Kathmandu, Lalitpur, and Bhaktapur calls go to NEOC. Other districts route to the local District Emergency Operation Centre.',
        },
        {
          id: 'nepal-police',
          service: 'Police',
          number: '100',
          description: 'Nepal Police emergency.',
        },
        {
          id: 'fire-brigade',
          service: 'Fire',
          number: '101',
          description: 'Fire Brigade.',
        },
        {
          id: 'ambulance',
          service: 'Ambulance',
          number: '102',
          description: 'Medical emergency transport.',
        },
        {
          id: 'traffic',
          service: 'Traffic',
          number: '103',
          description: 'Traffic Police.',
        },
        {
          id: 'apf',
          service: 'Armed Police rescue',
          number: '1114',
          description: 'Armed Police Force rescue.',
        },
      ],
      safetyGuidance: [
        {
          id: 'prep-kit',
          title: 'Emergency Go-Bag Readiness',
          summary:
            'Keep drinking water, flashlight, basic first aid, copies of ID documents, and charged power banks accessible.',
        },
        {
          id: 'official-channels',
          title: 'Rely on Verified Information',
          summary:
            'Wait for official advisories from local authorities before acting on unverified social media rumors.',
        },
        {
          id: 'evacuation-routes',
          title: 'Know Local Open Spaces',
          summary:
            'Identify open grounds and elevated routes in your municipality away from unstable slopes and riverbanks.',
        },
      ],
      plannedPlaceholders: [
        'Live Disaster Alerts Feed (Scheduled for next module)',
        'Interactive Disaster Map (Scheduled for next module)',
        'Verified Safe Locations Directory (Scheduled for next module)',
      ],
    },
  });
}
