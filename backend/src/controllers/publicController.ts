import { Request, Response } from 'express';

export function getPublicEmergencyInfo(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      notice:
        'Public emergency reference contacts are accessible to all users, including guests and pending accounts.',
      emergencyContacts: [
        {
          id: 'nepal-police',
          service: 'Nepal Police Emergency',
          number: '100',
          description: 'Immediate police assistance & crime/safety response',
        },
        {
          id: 'fire-brigade',
          service: 'Fire Brigade',
          number: '101',
          description: 'Fire & urban rescue emergency dispatch',
        },
        {
          id: 'ambulance',
          service: 'Ambulance Service',
          number: '102',
          description: 'Medical emergency transport',
        },
        {
          id: 'neoc',
          service: 'National Emergency Operations Center (NEOC)',
          number: '1149',
          description: 'Disaster coordination & emergency information helpline',
        },
        {
          id: 'apf',
          service: 'Armed Police Force Rescue Helpline',
          number: '1114',
          description: 'Disaster rescue & search support',
        },
        {
          id: 'traffic',
          service: 'Traffic Police',
          number: '103',
          description: 'Road blockage & traffic emergency information',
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
