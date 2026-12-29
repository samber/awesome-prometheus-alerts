# Creates a project with a pipeline, one failed job and a few queued jobs.
Feature.enable(:emit_sidekiq_histogram_metrics)
user = User.find_by_username('root')
project = user.namespace.projects.find_by(path: 'fixture') ||
  Projects::CreateService.new(user, name: 'fixture', path: 'fixture', namespace_id: user.namespace_id,
  organization_id: user.namespace.organization_id, initialize_with_readme: true).execute
abort project.errors.full_messages.join(', ') unless project.persisted?
ci = "test:\n  script: [\"true\"]\n"
Files::CreateService.new(project, user, branch_name: 'main', start_branch: 'main', commit_message: 'add ci',
  file_path: '.gitlab-ci.yml', file_content: ci).execute unless project.repository.blob_at('main', '.gitlab-ci.yml')
response = Ci::CreatePipelineService.new(project, user, ref: 'main').execute(:web)
pipeline = response.payload
abort "pipeline: #{response.message}" unless pipeline&.persisted?
sleep 30
pipeline.builds.reload.first&.drop!(:script_failure)
