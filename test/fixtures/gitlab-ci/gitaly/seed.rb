# Creates a repository, so Gitaly serves real RPCs.
user = User.find_by_username('root')
project = Projects::CreateService.new(user, name: 'fixture', path: 'fixture', namespace_id: user.namespace_id,
  organization_id: user.namespace.organization_id, visibility_level: Gitlab::VisibilityLevel::PUBLIC,
  initialize_with_readme: true).execute
abort project.errors.full_messages.join(', ') unless project.persisted?
